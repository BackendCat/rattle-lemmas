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
import { release } from '../paths.mts';
import {
  createPlanner,
  invalidId,
  isId,
  maxIdentifier,
  maxQuery,
  missingQuery,
  modes,
  searchError,
  unknownMode,
} from '../query/plan.mts';
import { createSearch } from '../search/search.mts';
import { installedShow, unknownId } from '../show/show.mts';

export const ToolName = { FIND: 'find_lemma', SHOW: 'show_lemma' } as const;

export const tools: Tool[] = [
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
          maxLength: maxQuery,
          description:
            "A goal like '(xs : List A) -> length (reverse xs) = length xs', a lemma name like 'drop_take_swap', or definitions like 'length take'. ASCII operators work.",
        },
        as: {
          type: 'string',
          enum: modes,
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
          maxLength: maxIdentifier,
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
    { name: 'rattle-lemmas', version: release.version },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) =>
    callTool(params.name, params.arguments ?? {}),
  );
  await server.connect(new StdioServerTransport());
}

type Arguments = Record<string, unknown>;

function createToolCalls(cards: Lemma[]) {
  const plan = createPlanner(cards);
  const search = createSearch(cards);
  const show = installedShow(cards);

  function findLemma({ query, as }: Arguments) {
    if (typeof query !== 'string') return failure(missingQuery);
    const problem = searchError(query);
    if (problem) return failure(problem);
    const mode = modes.find((known) => known === as);
    if (as !== undefined && !mode) return failure(unknownMode);
    return answer(search(plan(query, mode)));
  }

  function showLemma({ id }: Arguments) {
    if (typeof id !== 'string' || !isId(id)) return failure(invalidId);
    const guide = show(id);
    return guide ? answer(guide) : failure(unknownId(id, search));
  }

  return (name: string, args: Arguments): CallToolResult => {
    const tool = tools.find((known) => known.name === name);
    if (!tool) return failure(`Unknown tool ${name}.`);
    const accepted = tool.inputSchema.properties ?? {};
    const extra = Object.keys(args).find((key) => !Object.hasOwn(accepted, key));
    if (extra) return failure(`Unknown option --${extra}.`);
    return name === ToolName.SHOW ? showLemma(args) : findLemma(args);
  };
}

function answer(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

function failure(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}
