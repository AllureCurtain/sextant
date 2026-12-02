import { guideSearch, type Bindings } from "./agent-search";
export default {
  fetch(request: Request, env: Bindings) {
    return guideSearch(request, env.GUIDE_ORIGIN, env);
  },
};
