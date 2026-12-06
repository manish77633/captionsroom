# ARCHITECTURE

Next.js serves the workspace. Express owns authentication, projects, and signing. MongoDB stores durable project and job state. Redis queues media work for a separate Node.js worker. R2 stores private media.
