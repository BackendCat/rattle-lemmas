import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { readIndex } from '../catalog/read-index.mts';
import { release } from '../paths.mts';
import {
  createPlanner,
  limit,
  maxIdentifier,
  missing,
  modes,
  searchError,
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
          maxLength: limit,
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

function answer(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

function error(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}

export async function serve() {
  const cards = readIndex();
  const plan = createPlanner(cards);
  const search = createSearch(cards);
  const show = installedShow(cards);
  const server = new Server(
    { name: 'rattle-lemmas', version: release.version },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(
    CallToolRequestSchema,
    async ({ params: { name, arguments: args = {} } }) => {
      const tool = tools.find((t) => t.name === name);
      if (!tool) return error(`Unknown tool ${name}.`);
      const extra = Object.keys(args).find(
        (key) => !Object.hasOwn(tool.inputSchema.properties!, key),
      );
      if (extra) return error(`Unknown option --${extra}.`);
      const { id, query, as } = args;
      if (name === ToolName.SHOW) {
        if (typeof id !== 'string' || !id.trim() || id.length > maxIdentifier) {
          return error('Give an id returned by find.');
        }
        const found = show(id);
        return found ? answer(found) : error(unknownId(id, search));
      }
      if (typeof query !== 'string') return error(missing);
      const reason = searchError(query);
      if (reason) return error(reason);
      const mode = modes.find((m) => m === as);
      if (as !== undefined && !mode) return error('Choose goal, name or uses for --as.');
      return answer(search(plan(query, mode)));
    },
  );
  await server.connect(new StdioServerTransport());
}
