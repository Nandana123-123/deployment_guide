# Option menu 2: compute

| Option | Idle cost | Security notes | Effort | Pick this if | Trap |
|---|---|---|---|---|---|
| **Lambda** (zip or container) | ~0 | Per-function role, no inbound ports | Low | Short request/response work, API handlers, rule evaluation | 15-minute limit, cold starts, package size limits, no persistent disk |
| **Lambda + EFS / larger memory** | small | Same | Medium | Loading a graph into memory | EFS adds cost and VPC complexity; try S3 + larger memory first |
| **ECS Fargate task (run on demand)** | ~0 when no task runs | Task role, private subnet or public IP decision | Medium | Longer scans, Docker images from the demo | Public subnets with public IPs = exposure; NAT = cost |
| **ECS service (always on)** | per hour | Same | Medium | You really need a long-running process | Easy to forget to turn off |
| **AWS Batch** (module `aws-batch`) | ~0 | Job role | Medium | Many scan jobs | More moving parts than you need for a PoC |
| **Single small EC2** | per hour | Patch it, no SSH exposed (use SSM Session Manager) | Medium | You want the demo's docker-compose to run as is | Becomes a pet; stop it when idle |
| **EKS** | high base cost | Complex | High | Learning Kubernetes | Not for this PoC |

## Guidance
- The demo's docker-compose is a convenient shape, but **cloud services replace compose services** one by one; you need not recreate it.
- Fixture-based data is small. Lambda + S3 will carry you far.
- Measure before scaling: memory and timeout are the two knobs that matter on Lambda.

## Security
Run as non-root in containers, use read-only filesystems where possible, scan images (`trivy image`), pin base images.
