import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { saveSent, sentKeys } from '../outreach-sent.js';
import { productTool } from '../product-tools.js';
import { runOperator } from '../rr-operator.js';

const text = z.string().max(8000),
  id = z.string().min(1).max(500);
const contactFields = z
  .object({
    rank: z.number().int().min(1).max(1000000),
    name: z.string().trim().min(1).max(300),
    area: text,
    area_note: text,
    relationship: text,
    source: text,
    context: text,
    angle: text,
    proposed_message: text,
    status: text,
    profile_url: z
      .url({ protocol: /^https$/ })
      .max(2000)
      .nullable(),
  })
  .strict();
const listInput = { offset: z.number().int().min(0).max(1000000).default(0) };
async function result(response) {
  if (!response.ok)
    throw new Error(
      'Workbench rejected the request (HTTP ' + response.status + ').',
    );
  if (response.status === 204) return { saved: true };
  return response.json();
}
function registerProductTools(server, env, actor, product) {
  function tool(name, description, inputSchema, readOnlyHint, callback) {
    server.registerTool(
      actor.products.length === 1 ? name : product.replaceAll('-', '_') + '_' + name,
      {
        description,
        inputSchema,
        annotations: { readOnlyHint, openWorldHint: false },
      },
      async (args) => {
        const value = await callback(args);
        return { content: [{ type: 'text', text: JSON.stringify(value) }] };
      },
    );
  }
  const { accountId } = actor,
    db = env.EI_OUTREACH;
  const user = { ...actor, isOperator: true };
  if (product === 'ei') {
    tool(
      'list_investors',
      'List your private investor outreach records and sent status, 50 per page.',
      listInput,
      true,
      async ({ offset }) =>
        (
          await db
            .prepare(
              `SELECT i.*,s.prospect IS NOT NULL AS sent FROM ei_outreach_investor i LEFT JOIN workbench_outreach_sent s ON s.product='ei-investors' AND s.owner=i.owner_account_id AND s.prospect=i.id WHERE i.owner_account_id=? ORDER BY i.rank,i.id LIMIT 50 OFFSET ?`,
            )
            .bind(accountId, offset)
            .all()
        ).results,
    );
    tool(
      'edit_investor',
      'Update an investor outreach draft or relationship notes.',
      {
        id,
        fields: z
          .object({
            proposed_message: text.optional(),
            connection_note: text.optional(),
            contact_note: text.optional(),
          })
          .strict()
          .refine((f) => Object.keys(f).length > 0),
      },
      false,
      async ({ id, fields }) => {
        const r = await db
          .prepare(
            `UPDATE ei_outreach_investor SET ${Object.keys(fields)
              .map((k) => k + '=?')
              .join(',')} WHERE owner_account_id=? AND id=?`,
          )
          .bind(...Object.values(fields), accountId, id)
          .run();
        if (!r.meta.changes) throw new Error('Investor not found.');
        return { id, saved: true };
      },
    );
    tool(
      'list_contacts',
      'List your private Ei outreach contacts, 50 per page, including draft text and sent state.',
      listInput,
      true,
      async ({ offset }) =>
        (
          await db
            .prepare(
              `SELECT c.*, s.prospect IS NOT NULL AS sent FROM ei_outreach_contact c
      LEFT JOIN workbench_outreach_sent s ON s.product='ei' AND s.owner=c.owner_account_id AND s.prospect=c.id
      WHERE c.owner_account_id=? ORDER BY c.rank,c.id LIMIT 50 OFFSET ?`,
            )
            .bind(accountId, offset)
            .all()
        ).results,
    );
    tool(
      'create_contact',
      'Create a private outreach contact. Supply a stable unique id for retries.',
      { id, fields: contactFields },
      false,
      async ({ id, fields }) => {
        const keys = Object.keys(fields);
        const r = await db
          .prepare(
            `INSERT INTO ei_outreach_contact(owner_account_id,id,${keys.join(',')}) VALUES(?,?,${keys.map(() => '?').join(',')}) ON CONFLICT(owner_account_id,id) DO NOTHING`,
          )
          .bind(accountId, id, ...Object.values(fields))
          .run();
        return { id, created: !!r.meta.changes };
      },
    );
    tool(
      'edit_contact',
      'Update the supplied fields of one of your Ei outreach contacts.',
      {
        id,
        fields: contactFields
          .partial()
          .refine((f) => Object.keys(f).length > 0),
      },
      false,
      async ({ id, fields }) => {
        const r = await db
          .prepare(
            `UPDATE ei_outreach_contact SET ${Object.keys(fields)
              .map((k) => k + '=?')
              .join(',')} WHERE owner_account_id=? AND id=?`,
          )
          .bind(...Object.values(fields), accountId, id)
          .run();
        if (!r.meta.changes) throw new Error('Contact not found.');
        return { id, saved: true };
      },
    );
  }
  if (product === 'ready-room' || product === 'blobjot') {
    const prospects =
      product === 'ready-room'
        ? env.rrProspects
        : env.prospects.map((r) => ({ key: r.channel + ':' + r.name, ...r }));
    tool(
      'list_prospects',
      'List campaign prospects, their stable keys and current outreach status, 50 per page.',
      listInput,
      true,
      async ({ offset }) => {
        const sent = new Set(await sentKeys(db, product));
        return prospects
          .slice(offset, offset + 50)
          .map((r) => ({ ...r, sent: sent.has(r.key) }));
      },
    );
  }
  if (product !== 'coevolent') {
    tool(
      'set_outreach_sent',
      'Set or clear the sent checkbox. This records status without contacting the prospect.',
      {
        key: id,
        sent: z.boolean(),
        ...(product === 'ei'
          ? { list: z.enum(['contacts', 'investors']).default('contacts') }
          : {}),
      },
      false,
      async ({ key, sent, list }) => {
        if (
          (product === 'ready-room' &&
            !env.rrProspects.some((r) => r.key === key)) ||
          (product === 'blobjot' &&
            !env.prospects.some((r) => r.channel + ':' + r.name === key))
        )
          throw new Error('Unknown prospect key.');
        const form = new URLSearchParams({
          product:
            product === 'ei' && list === 'investors' ? 'ei-investors' : product,
          key,
          sent: sent ? '1' : '0',
        });
        return result(
          await saveSent(
            new Request('https://' + env.SITE_HOST + '/admin/outreach-sent', { method: 'POST', body: form }),
            env,
            user,
            (_, status) => new Response(null, { status }),
          ),
        );
      },
    );
  }
  if (product === 'ready-room') {
    const version = z.string().regex(/^v\d{2}\.\d{2}\.\d{2}$/);
    tool(
      'list_onboarding_checks',
      'Read releases, or list checks for a specific release.',
      { version: version.optional() },
      true,
      async ({ version }) =>
        result(
          await runOperator(
            env,
            user,
            '/api/operator/dashboard/releases' + (version ? '/' + version : ''),
          ),
        ),
    );
    tool(
      'set_onboarding_check',
      'Record or clear a test result for a release setup.',
      {
        version,
        setup: z.string().regex(/^[a-z0-9-]{1,100}$/),
        tested: z.boolean(),
      },
      false,
      async ({ version, setup, tested }) =>
        result(
          await runOperator(
            env,
            user,
            '/api/operator/dashboard/releases/' + version + '/' + setup,
            'PUT',
            { tested },
          ),
        ),
    );
  }
  if (product === 'coevolent') {
    async function co(path, method = 'GET', payload) {
      const origin = 'https://' + env.SITE_HOST;
      return result(
        await productTool(
          new Request(origin + '/admin/tools/coevolent/api/' + path, {
            method,
            headers: { Origin: origin, 'Content-Type': 'application/json' },
            body: payload ? JSON.stringify(payload) : undefined,
          }),
          env,
          user,
        ),
      );
    }
    tool(
      'list_messages',
      'List outreach messages with delivery history, 50 per page.',
      listInput,
      true,
      async ({ offset }) => {
        const data = await co('outreach');
        return data.messages.slice(offset, offset + 50).map((m) => ({
          ...m,
          events: data.events.filter((e) => e.message_id === m.id),
        }));
      },
    );
    tool(
      'record_outreach_activity',
      'Append an activity to a message. Use a stable event UUID when retrying.',
      {
        message_id: z.uuid(),
        id: z.uuid(),
        kind: z.enum([
          'draft',
          'scheduled',
          'sent',
          'bounce',
          'reply',
          'qualified_reply',
          'email_open',
          'report_visit',
          'preview',
          'internal',
          'unknown',
        ]),
        occurred_at: z.iso.datetime(),
        source: z.string().min(1).max(160),
        note: z.string().max(3000),
      },
      false,
      ({ message_id, ...event }) =>
        co('outreach/' + message_id + '/events', 'POST', event),
    );
    for (const collection of ['inquiries', 'runs']) {
      tool(
        'list_' + collection,
        'List Coevolent ' +
          collection +
          ' with their ids. Use nextOffset to continue.',
        listInput,
        true,
        async ({ offset }) => co(collection + '?offset=' + offset),
      );
    }
    tool(
      'edit_run',
      'Update a simulation run record in the workbench.',
      {
        id: z.string().regex(/^[\w-]+$/),
        status: text.optional(),
        summary: text.optional(),
      },
      false,
      ({ id, ...fields }) => co('runs/' + id, 'PATCH', fields),
    );
    tool(
      'edit_inquiry',
      'Edit the status or notes of an inquiry.',
      {
        id: z.string().regex(/^[\w-]+$/),
        status: text.optional(),
        notes: text.optional(),
      },
      false,
      ({ id, ...fields }) => co('inquiries/' + id, 'PATCH', fields),
    );
  }
}
export async function agentMcp(request, env, actor) {
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const server = new McpServer({ name: 'ei-workbench', version: '1.0.0' });
  for (const product of actor.products) registerProductTools(server, env, actor, product);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
