import type { ButtonHTMLAttributes } from 'react';
import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonClass';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** A button in the app's style. `type` defaults to "button" (pass "submit" inside forms). */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  const classes = className
    ? `${buttonClass(variant, size)} ${className}`
    : buttonClass(variant, size);
  return <button type={type} className={classes} {...props} />;
}
