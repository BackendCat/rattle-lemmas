/**
 * The MCP server behind `rattle-lemmas mcp`. It answers with the same JSON as the command
 * line, and reads the index once per session.
 * @module
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';
import type { Lemma } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { RELEASE } from '../paths.mts';
import {
  INVALID_ID,
  isId,
  isMode,
  MAX_ID_LENGTH,
  MAX_QUERY_LENGTH,
  MISSING_QUERY,
  MODES,
  searchError,
  UNKNOWN_MODE,
} from '../query/plan.mts';
import { unknownId } from '../search/advice.mts';
import type { SearchReply } from '../search/reply.mts';
import { createSearch, installedPlanner } from '../search/search.mts';
import { type Guide, installedShow } from '../show/show.mts';

export const ToolName = { FIND: 'find_lemma', SHOW: 'show_lemma' } as const;
export type ToolName = (typeof ToolName)[keyof typeof ToolName];

export const TOOLS: Tool[] = [
  {
    name: ToolName.FIND,
    description:
      'Search for an existing proof before you state or prove a helper lemma in Rattle or AnTT. ' +
      'Paste a goal as the AnTT checker prints it, or pass a lemma name or definitions. Compare premises before using one of the five results.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: {
        query: {
          type: 'string',
          maxLength: MAX_QUERY_LENGTH,
          description:
            "A goal like '(xs : List A) -> length (reverse xs) = length xs', a lemma name like 'drop_take_swap', or definitions like 'length take'. ASCII operators work.",
        },
        as: {
          type: 'string',
          enum: MODES,
          description: 'Set only if readAs shows the query was misread.',
        },
      },
    },
  },
  {
    name: ToolName.SHOW,
    description:
      'Get imports, antt-project.json settings, setup commands, checked examples and sources before editing the proof. ' +
      'Set the library name in antt-project.json to the module prefix of the printed file.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: {
          type: 'string',
          maxLength: MAX_ID_LENGTH,
          description: 'An id returned by find_lemma.',
        },
      },
    },
  },
];

export async function serve() {
  const cards = readIndex();
  const callTool = createToolCalls(cards);

  const server = new Server(
    { name: 'rattle-lemmas', version: RELEASE.version },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) =>
    callTool(params.name, params.arguments ?? {}),
  );
  await server.connect(new StdioServerTransport());
}

/** Clients can send anything, whatever the schema says. */
type Arguments = Record<string, unknown>;

function createToolCalls(cards: Lemma[]) {
  const plan = installedPlanner(cards);
  const search = createSearch(cards);
  const show = installedShow(cards);

  function findLemma({ query, as }: Arguments) {
    if (typeof query !== 'string') return failure(MISSING_QUERY);
    const problem = searchError(query);
    if (problem) return failure(problem);
    if (as !== undefined && !isMode(as)) return failure(UNKNOWN_MODE);
    return answer(search(plan(query, as)));
  }

  function showLemma({ id }: Arguments) {
    if (typeof id !== 'string' || !isId(id)) return failure(INVALID_ID);
    const guide = show(id);
    return guide ? answer(guide) : failure(unknownId(id, search));
  }

  return (name: string, args: Arguments): CallToolResult => {
    const extra = unknownArgument(name, args);
    if (extra) return failure(`Unknown option --${extra}.`);

    switch (name) {
      case ToolName.FIND:
        return findLemma(args);
      case ToolName.SHOW:
        return showLemma(args);
      default:
        return failure(`Unknown tool ${name}.`);
    }
  };
}

function unknownArgument(name: string, args: Arguments): string | undefined {
  const tool = TOOLS.find((known) => known.name === name);
  if (!tool) return undefined;

  const accepted = tool.inputSchema.properties ?? {};
  return Object.keys(args).find((key) => !Object.hasOwn(accepted, key));
}

function answer(reply: SearchReply | Guide): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(reply) }],
    structuredContent: { ...reply },
  };
}

function failure(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}
