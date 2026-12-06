terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
    null = {
      source  = "hashicorp/null"
      version = "~> 3.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
  }
}

provider "aws" {
  region  = var.region
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      owner    = var.owner
      purpose  = "cspm-sandbox-secure"
      expires  = var.expires_tag
      project  = "cloud-deploy-lab"
      managed  = "opentofu"
    }
  }
}

# CloudFront certificates / WAF (if enabled) require us-east-1
provider "aws" {
  alias   = "us_east_1"
  region  = "us-east-1"
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      owner   = var.owner
      purpose = "cspm-sandbox-secure"
      expires = var.expires_tag
    }
  }
}