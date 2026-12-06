# tofu-starter: a hello bucket

A deliberately tiny skeleton so your first apply and destroy are boring. It is **not** a solution.
Your next step is to replace the plain resource with the `aws-s3-bucket` golden module from
`netraom-tofu-modules` (relative path source) and read what changes.

```bash
export AWS_PROFILE=<your-sso-profile>
aws sts get-caller-identity
tofu init
tofu plan -var owner=<you> -var name_suffix=<unique>
tofu apply -var owner=<you> -var name_suffix=<unique>
tofu destroy -var owner=<you> -var name_suffix=<unique>
```
