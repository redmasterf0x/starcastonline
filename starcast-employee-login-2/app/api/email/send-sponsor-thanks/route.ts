import { Resend } from "resend"
import { NextRequest, NextResponse } from "next/server"
import { requireAdminRoute } from "@/lib/require-admin-route"
import { escapeHtml } from "@/lib/html-sanitize"

const resend = new Resend(process.env.RESEND_API_KEY || "re_dummy_build_placeholder")

export async function POST(req: NextRequest) {
  const guard = await requireAdminRoute()
  if (!guard.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: guard.status })
  }

  try {
    const { email, companyName, packageName } = await req.json()

    if (!email || !companyName || !packageName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const safeCompany = escapeHtml(companyName)
    const safePackage = escapeHtml(packageName)

    await resend.emails.send({
      from: "StarCast Media <noreply@starcast.online>",
      to: email,
      subject: `Thank you for your sponsorship, ${String(companyName).slice(0, 100)}!`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; background-color: #05052d; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #05052d; padding: 40px 20px;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #0c0c3f; border-radius: 12px; overflow: hidden;">
                  <tr>
                    <td style="padding: 40px 40px 20px; text-align: center; border-bottom: 1px solid #20205a;">
                      <h1 style="color: #ea6f2a; font-size: 28px; margin: 0 0 10px;">StarCast Media</h1>
                      <p style="color: #9a9fc4; font-size: 14px; margin: 0;">Thank you for your sponsorship!</p>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 40px;">
                      <h2 style="color: #f5f7ff; font-size: 22px; margin: 0 0 20px;">Welcome, ${safeCompany}!</h2>
                      <p style="color: #9a9fc4; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                        We're thrilled to have you on board as a sponsor! Your purchase of the <strong style="color: #ea6f2a;">${safePackage}</strong> has been confirmed.
                      </p>
                      <p style="color: #9a9fc4; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                        Our team will be in touch at our earliest convenience to discuss the next steps and how we can best showcase your brand across our programming.
                      </p>
                      <p style="color: #9a9fc4; font-size: 14px; line-height: 1.6; margin: 30px 0 0;">
                        Questions? Reply to this email or contact us at <a href="mailto:starcastlivemedia@gmail.com" style="color: #ea6f2a;">starcastlivemedia@gmail.com</a>
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Failed to send sponsor thank you email:", error)
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 })
  }
}
