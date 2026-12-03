import { routes } from '../server/routes.js'

export function POST(request: Request) {
  return routes['/api/teacher'](request)
}
