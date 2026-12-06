"use server"

import { stripe } from "@/lib/stripe"
import { getPackageById } from "@/lib/products"
import { db } from "@/lib/db"
import { sponsors } from "@/lib/db/schema"
import { and, eq, ne } from "drizzle-orm"
import { Resend } from "resend"
import { escapeHtml } from "@/lib/html-sanitize"

const resend = new Resend(process.env.RESEND_API_KEY || "re_dummy_build_placeholder")

export interface SponsorFormData {
  packageId: string
  companyName: string
  companyEmail: string
  contactName: string
  contactPhone?: string
  websiteUrl?: string
  socialFacebook?: string
  socialInstagram?: string
  socialTwitter?: string
  socialLinkedin?: string
  commercialUrl?: string
  logoUrl?: string
}

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://starcast.online"

export async function createSponsorCheckout(formData: SponsorFormData) {
  const pkg = getPackageById(formData.packageId)
  if (!pkg) return { error: "Invalid package selected" }

  const [sponsor] = await db
    .insert(sponsors)
    .values({
      packageId: pkg.id,
      packageName: pkg.name,
      amountCents: pkg.priceInCents,
      status: "pending",
      name: formData.companyName,
      companyName: formData.companyName,
      companyEmail: formData.companyEmail,
      contactName: formData.contactName,
      contactPhone: formData.contactPhone ?? null,
      websiteUrl: formData.websiteUrl ?? null,
      socialFacebook: formData.socialFacebook ?? null,
      socialInstagram: formData.socialInstagram ?? null,
      socialTwitter: formData.socialTwitter ?? null,
      socialLinkedin: formData.socialLinkedin ?? null,
      commercialUrl: formData.commercialUrl ?? null,
      logoUrl: formData.logoUrl ?? null,
    })
    .returning()

  if (!sponsor) return { error: "Failed to create sponsor record" }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: pkg.priceInCents,
            product_data: {
              name: pkg.name,
              description: pkg.description,
            },
          },
        },
      ],
      customer_email: formData.companyEmail,
      payment_intent_data: {
        metadata: {
          sponsor_id: sponsor.id,
          package_id: pkg.id,
          company_name: formData.companyName,
        },
      },
      metadata: {
        sponsor_id: sponsor.id,
        package_id: pkg.id,
        company_name: formData.companyName,
      },
      success_url: `${baseUrl}/sponsors/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/sponsors?cancelled=1`,
    })

    await db
      .update(sponsors)
      .set({ stripeSessionId: session.id })
      .where(eq(sponsors.id, sponsor.id))

    return { checkoutUrl: session.url, sessionId: session.id }
  } catch (error: any) {
    await db.delete(sponsors).where(eq(sponsors.id, sponsor.id)).catch(() => {})
    return { error: error?.message || "Failed to create checkout session" }
  }
}

export async function verifySponsorPayment(sessionId: string) {
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)

    if (session.payment_status === "paid") {
      const sponsorId = session.metadata?.sponsor_id
      if (!sponsorId) return { success: false, error: "No sponsor_id in session" }

      // Atomically transition pending -> paid so refreshing the success page never sends duplicate emails
      const [firstTransition] = await db
        .update(sponsors)
        .set({
          status: "paid",
          stripeCustomerId: session.customer as string,
        })
        .where(and(eq(sponsors.id, sponsorId), ne(sponsors.status, "paid")))
        .returning()

      if (
        firstTransition?.companyEmail &&
        process.env.RESEND_API_KEY &&
        !process.env.RESEND_API_KEY.startsWith("re_dummy")
      ) {
        const safeCompany = escapeHtml(firstTransition.companyName)
        const safePackage = escapeHtml(firstTransition.packageName)
        await resend.emails
          .send({
            from: "StarCast Media <noreply@starcast.online>",
            to: firstTransition.companyEmail,
            subject: `Thank you for your sponsorship, ${String(firstTransition.companyName || "Partner").slice(0, 100)}!`,
            html: `
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#05052d;color:#f5f7ff;padding:36px;max-width:600px;margin:0 auto;border-radius:12px;">
                <h1 style="color:#ea6f2a;margin:0 0 8px;">StarCast Media</h1>
                <h2 style="color:#f5f7ff;margin:0 0 16px;">Welcome, ${safeCompany}!</h2>
                <p style="color:#dbe0fb;line-height:1.6;">
                  Your sponsorship purchase of <strong style="color:#ffd166;">${safePackage}</strong> has been confirmed. Our broadcast team will reach out shortly to coordinate your campaign!
                </p>
              </div>
            `,
          })
          .catch(() => {})
      }

      const [updated] = firstTransition
        ? [firstTransition]
        : await db.select().from(sponsors).where(eq(sponsors.id, sponsorId)).limit(1)

      // The success page reads snake_case fields, so normalize the Drizzle row
      // (camelCase) before returning — otherwise it renders "$NaN" and blanks.
      const sponsor = updated
        ? {
            id: updated.id,
            package_name: updated.packageName,
            company_name: updated.companyName,
            company_email: updated.companyEmail,
            amount_cents: updated.amountCents,
            status: updated.status,
          }
        : null

      return { success: true, sponsor }
    }

    return { success: false, error: "Payment not completed" }
  } catch (error: any) {
    return { success: false, error: "Failed to verify payment" }
  }
}
