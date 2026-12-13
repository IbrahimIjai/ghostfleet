import {type RouteConfig,index,route} from "@react-router/dev/routes"

export default [
index("routes/home.tsx"),
route("lobby","routes/lobby.tsx"),
route("game/:id","routes/game.tsx"),
route("rules","routes/rules.tsx")
] satisfies RouteConfig
