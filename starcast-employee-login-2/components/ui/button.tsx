import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[0.015em] transition-all duration-200 cursor-pointer disabled:pointer-events-none disabled:opacity-50 active:translate-y-[1px] active:scale-[0.985] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-b from-[#f47b35] to-[#d95816] text-white border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.26),0_6px_18px_rgba(234,111,42,0.26)] hover:brightness-110 hover:-translate-y-[1px]',
        destructive:
          'bg-gradient-to-b from-red-500 to-red-700 text-white border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110 focus-visible:ring-destructive/25',
        outline:
          'border border-white/[0.16] bg-white/[0.05] text-[#f4f7ff] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-white/[0.11] hover:border-white/[0.28] hover:text-white hover:-translate-y-[1px]',
        secondary:
          'bg-white/[0.09] text-[#f4f7ff] border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] hover:bg-white/[0.15] hover:text-white',
        ghost:
          'text-[#e6ebff] hover:bg-white/[0.08] hover:text-white',
        link: 'text-[#ffd166] underline-offset-4 hover:underline hover:text-white',
      },
      size: {
        default: 'h-10 px-4 py-2 has-[>svg]:px-3.5',
        sm: 'h-8.5 rounded-lg gap-1.5 px-3.5 has-[>svg]:px-2.5 text-xs',
        lg: 'h-11 rounded-xl px-6 has-[>svg]:px-4',
        icon: 'size-9.5 rounded-xl',
        'icon-sm': 'size-8 rounded-lg',
        'icon-lg': 'size-10.5 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : 'button'

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
