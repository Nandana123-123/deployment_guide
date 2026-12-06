# Optional threat detection (~low $/month; disable with enable_guardduty = false).

resource "aws_guardduty_detector" "main" {
  count  = var.enable_guardduty ? 1 : 0
  enable = true
}