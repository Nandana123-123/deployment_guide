# sam-starter: a hello function

A tiny skeleton, **not a solution**. Try it to feel the SAM loop, then decide whether SAM fits your design.

```bash
sam validate
sam build
sam deploy --guided          # first time; review the change set
sam logs -n HelloFunction --tail
sam delete                   # teardown
```

Things to notice: the function role is created for you, so in the sandbox it must carry the permissions boundary
(see the `PermissionsBoundary` property) and an `owner` tag. Replace `<account-id>` with yours.
