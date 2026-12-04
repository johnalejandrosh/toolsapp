import { agentBindings } from "@/data/tmux";
import { buildAgentPrompt, ORIGIN_PLACEHOLDER } from "@/lib/tmux-dotfiles";

// Markdown para pasarle a un agente de código. Prerenderizado en build.
export function GET() {
  const md = buildAgentPrompt(undefined, agentBindings()).replaceAll(ORIGIN_PLACEHOLDER, "http://<host-de-toolbox>:<puerto>");
  return new Response(md, {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": 'inline; filename="setup-tmux.md"',
    },
  });
}
