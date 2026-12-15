import { index, type RouteConfig, route } from "@react-router/dev/routes"

export default [
  index("routes/home.tsx"),
  route("rules", "routes/rules.tsx"),
  route("pitch", "routes/pitch.tsx"),
  route("lobby", "routes/lobby.tsx"),
  route("game/:id", "routes/game.tsx"),
] satisfies RouteConfig
