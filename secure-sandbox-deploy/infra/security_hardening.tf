# Low-cost security extras (no WAF/KMS/GuardDuty monthly fees by default).

resource "random_password" "origin_verify" {
  length           = 48
  special          = true
  override_special = "-_"
}

resource "random_password" "csrf_hmac" {
  length           = 32
  special          = false
}