import { bindings, defineConfig, triggers } from "cf/config";

const ACCOUNT_ID = "e3078a6ef48d510b1bceba4f851c7690";

export default defineConfig((ctx) => {
	switch (ctx.mode) {
		case "staging": {
			return {
				accountId: ACCOUNT_ID,
				worker: {
					name: "emergent-instruments-site-staging",
					compatibilityDate: "2026-10-05",
					compatibilityFlags: [
						"global_fetch_strictly_public",
						"nodejs_compat",
					],
					entrypoint: "src/worker-entry.js",
					workersDev: false,
					observability: {
						enabled: true,
						traces: {
							enabled: true,
						},
					},
					assets: {
						runWorkerFirst: true,
					},
					domains: [
						"site-staging.emergentinstruments.com",
					],
					triggers: [
						triggers.fetch({
							pattern: "staging.blobjot.com/operator*",
							zone: "blobjot.com",
						}),
						triggers.fetch({
							pattern: "staging.readyroom.dev/admin*",
							zone: "readyroom.dev",
						}),
						triggers.fetch({
							pattern: "staging.readyroom.dev/operator/waitlist*",
							zone: "readyroom.dev",
						}),
						triggers.fetch({
							pattern: "staging.emergentinstruments.com/*",
							zone: "emergentinstruments.com",
						}),
					],
					env: {
						SITE_HOST: bindings.text("staging.emergentinstruments.com"),
						RR: bindings.d1({
							name: "readyroom-staging",
							id: "fff3aa01-82af-425e-9f69-cabba50e5eed",
						}),
						BJ: bindings.d1({
							name: "emergent-instruments-staging",
							id: "0f9e459d-7a39-439f-84fd-4939e65d63a7",
						}),
						// Apply migrations with: npm run db:migrate:staging (--dir migrations/ei-outreach)
						EI_OUTREACH: bindings.d1({
							name: "ei-outreach-staging",
							id: "d0fa97f1-8ae9-494e-b4a5-3569f1fdca1b",
						}),
						// Apply migrations with: npm run db:migrate:directory:staging (--dir migrations/crude-directory)
						CRUDE_DIR: bindings.d1({
							name: "crude-oil-directory-staging",
							id: "c57dfb61-0160-4063-b3a7-e585d7fc5738",
						}),
						CO: bindings.d1({
							name: "ei-coevolent-admin-staging",
							id: "42a6b2f1-c09e-4870-886a-8b4e802d40c7",
						}),
						OAUTH_KV: bindings.kv({
							id: "71a32bfb979144c8a1ffd898ec3790a4",
						}),
						RR_FILES: bindings.r2({
							name: "readyroom-staging",
						}),
						CO_FILES: bindings.r2({
							name: "ei-coevolent-admin-staging",
						}),
						RR_EMAIL: bindings.sendEmail({
							allowedSenderAddresses: [
								"notifications@mail.readyroom.dev",
							],
						}),
						APP: bindings.worker({
							worker: "emergent-instruments-staging",
						}),
						// External Durable Object exported by ready-room-staging (OrgJobsDO).
						RR_JOBS: bindings.durableObject({
							worker: "ready-room-staging",
							exportName: "OrgJobsDO",
						}),
						ASSETS: bindings.assets(),
					},
				},
			};
		}
		case "production": {
			return {
				accountId: ACCOUNT_ID,
				worker: {
					name: "emergent-instruments-site-production",
					compatibilityDate: "2026-10-05",
					compatibilityFlags: [
						"global_fetch_strictly_public",
						"nodejs_compat",
					],
					entrypoint: "src/worker-entry.js",
					workersDev: false,
					observability: {
						enabled: true,
						traces: {
							enabled: true,
						},
					},
					assets: {
						runWorkerFirst: true,
					},
					domains: [
						"emergentinstruments.com",
						"www.emergentinstruments.com",
						"emergentinstruments.org",
						"www.emergentinstruments.org",
						"nomorum.org",
						"www.nomorum.org",
						"nomorum.com",
						"www.nomorum.com",
					],
					triggers: [
						triggers.fetch({
							pattern: "blobjot.com/operator*",
							zone: "blobjot.com",
						}),
						triggers.fetch({
							pattern: "readyroom.dev/admin*",
							zone: "readyroom.dev",
						}),
						triggers.fetch({
							pattern: "readyroom.dev/operator/waitlist*",
							zone: "readyroom.dev",
						}),
						triggers.fetch({
							pattern: "runreadyroom.com/admin*",
							zone: "runreadyroom.com",
						}),
						triggers.fetch({
							pattern: "runreadyroom.com/operator/waitlist*",
							zone: "runreadyroom.com",
						}),
						triggers.fetch({
							pattern: "coevolent.com/admin*",
							zone: "coevolent.com",
						}),
						triggers.fetch({
							pattern: "www.coevolent.com/admin*",
							zone: "coevolent.com",
						}),
					],
					env: {
						SITE_HOST: bindings.text("emergentinstruments.com"),
						RR: bindings.d1({
							name: "readyroom-production",
							id: "894c1464-5a86-4dbb-9bff-74a8a692d00c",
						}),
						BJ: bindings.d1({
							name: "emergent-instruments-production",
							id: "60957b6c-eb1b-4a37-bc9e-3081c7391c80",
						}),
						// Apply migrations with: npm run db:migrate:production (--dir migrations/ei-outreach)
						EI_OUTREACH: bindings.d1({
							name: "ei-outreach-production",
							id: "b9c06a33-ede1-43bd-bcd9-4e02434b37b5",
						}),
						// Apply migrations with: npm run db:migrate:directory:production (--dir migrations/crude-directory)
						CRUDE_DIR: bindings.d1({
							name: "crude-oil-directory-production",
							id: "52174a41-fff2-4fc8-a3dc-4ab3d5516237",
						}),
						CO: bindings.d1({
							name: "coevolent-db",
							id: "732098f9-2510-4ece-ba38-fd604c4bb9b2",
						}),
						OAUTH_KV: bindings.kv({
							id: "28aebdb0677f4c948a2c429841ba5945",
						}),
						RR_FILES: bindings.r2({
							name: "readyroom-production",
						}),
						CO_FILES: bindings.r2({
							name: "coevolent-artifacts",
						}),
						RR_EMAIL: bindings.sendEmail({
							allowedSenderAddresses: [
								"notifications@mail.readyroom.dev",
							],
						}),
						APP: bindings.worker({
							worker: "emergent-instruments-production",
						}),
						// External Durable Object exported by ready-room-production (OrgJobsDO).
						RR_JOBS: bindings.durableObject({
							worker: "ready-room-production",
							exportName: "OrgJobsDO",
						}),
						ASSETS: bindings.assets(),
					},
				},
			};
		}
		default: {
			return {
				accountId: ACCOUNT_ID,
				worker: {
					name: "emergent-instruments-site",
					compatibilityDate: "2026-10-05",
					compatibilityFlags: [
						"global_fetch_strictly_public",
						"nodejs_compat",
					],
					entrypoint: "src/worker-entry.js",
					workersDev: false,
					observability: {
						enabled: true,
						traces: {
							enabled: true,
						},
					},
					assets: {
						runWorkerFirst: true,
					},
					env: {
						ASSETS: bindings.assets(),
					},
				},
			};
		}
	}
});
