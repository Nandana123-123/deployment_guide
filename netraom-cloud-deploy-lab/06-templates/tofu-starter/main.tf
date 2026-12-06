terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

variable "owner" {
  type = string
}

variable "name_suffix" {
  type        = string
  description = "Make the bucket name globally unique (e.g. your initials + a number)."
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      owner   = var.owner
      purpose = "cloud-deploy-lab"
    }
  }
}

resource "aws_s3_bucket" "hello" {
  bucket        = "lab-hello-${var.name_suffix}"
  force_destroy = true # PoC only: lets destroy succeed with objects inside
}

resource "aws_s3_bucket_public_access_block" "hello" {
  bucket                  = aws_s3_bucket.hello.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

output "bucket" {
  value = aws_s3_bucket.hello.id
}
