resource "aws_cognito_user_pool" "main" {
  name = "${local.prefix}-users"

  username_configuration {
    case_sensitive = false
  }

  mfa_configuration = "OPTIONAL"

  software_token_mfa_configuration {
    enabled = true
  }

  password_policy {
    minimum_length    = 12
    require_lowercase = true
    require_numbers   = true
    require_symbols   = true
    require_uppercase = true
  }

  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  schema {
    name                = "email"
    attribute_data_type = "String"
    required            = true
    mutable             = true
  }
}

resource "aws_cognito_user_pool_client" "spa" {
  name         = "${local.prefix}-spa"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false

  explicit_auth_flows = [
    "ALLOW_USER_PASSWORD_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH",
    "ALLOW_USER_SRP_AUTH",
  ]

  supported_identity_providers = ["COGNITO"]

  prevent_user_existence_errors = "ENABLED"

  enable_token_revocation = true

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 7

  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  # Login uses USER_PASSWORD_AUTH from the SPA (no Hosted UI redirect).
  allowed_oauth_flows_user_pool_client = false
}

resource "aws_cognito_user_pool_domain" "main" {
  domain       = local.cognito_domain_prefix
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_user" "demo" {
  user_pool_id = aws_cognito_user_pool.main.id
  username     = "demo@${var.owner}.sandbox"

  attributes = {
    email          = "demo@${var.owner}.sandbox"
    email_verified = "true"
  }

  message_action = "SUPPRESS"
}

resource "null_resource" "demo_permanent_password" {
  triggers = {
    user_id = aws_cognito_user.demo.username
  }

  provisioner "local-exec" {
    command     = "aws cognito-idp admin-set-user-password --user-pool-id ${aws_cognito_user_pool.main.id} --username ${aws_cognito_user.demo.username} --password \"${var.demo_user_password}\" --permanent ${var.aws_profile != "" ? "--profile ${var.aws_profile}" : ""}"
    interpreter = ["PowerShell", "-Command"]
  }

  depends_on = [aws_cognito_user.demo]
}