import { defineWranglerConfig } from "wrangler/experimental-config";

export default defineWranglerConfig((ctx) => {
	switch (ctx.mode) {
		case "staging": {
			return {
				rules: [
					{
						type: "Text",
						globs: [
							"**/*.csv",
							"**/*.txt",
						],
						fallthrough: true,
					},
					{
						type: "Data",
						globs: [
							"**/*.png",
						],
						fallthrough: true,
					},
				],
				build: {
					command: "python3 scripts/prepare-admin-data.py && node scripts/bundle-ready-room-operator.mjs && node scripts/bundle-product-tools.mjs",
				},
				types: {
					generate: false,
				},
				assetsDirectory: "./public",
			};
		}
		case "production": {
			return {
				rules: [
					{
						type: "Text",
						globs: [
							"**/*.csv",
							"**/*.txt",
						],
						fallthrough: true,
					},
					{
						type: "Data",
						globs: [
							"**/*.png",
						],
						fallthrough: true,
					},
				],
				build: {
					command: "python3 scripts/prepare-admin-data.py && node scripts/bundle-ready-room-operator.mjs && node scripts/bundle-product-tools.mjs",
				},
				types: {
					generate: false,
				},
				assetsDirectory: "./public",
			};
		}
		default: {
			return {
				rules: [
					{
						type: "Text",
						globs: [
							"**/*.csv",
							"**/*.txt",
						],
						fallthrough: true,
					},
					{
						type: "Data",
						globs: [
							"**/*.png",
						],
						fallthrough: true,
					},
				],
				build: {
					command: "python3 scripts/prepare-admin-data.py && node scripts/bundle-ready-room-operator.mjs && node scripts/bundle-product-tools.mjs",
				},
				types: {
					generate: false,
				},
				assetsDirectory: "./public",
			};
		}
	}
});
