import type { FastifyInstance } from 'fastify'

export function registerHealth(app: FastifyInstance): void {
  app.get('/health', async () => ({ ok: true, service: 'growbuddy-sync', time: new Date().toISOString() }))
}
