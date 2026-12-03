import { routes } from '../server/routes.js'

export function GET(request: Request) {
  return routes['/api/health'](request)
}
