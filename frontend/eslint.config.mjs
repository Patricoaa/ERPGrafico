// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from "eslint-plugin-storybook";

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";
import fsdNoApiInComponent from "./eslint-rules/fsd-no-api-in-component.mjs";
import paginationNoEnvelopeDiscard from "./eslint-rules/pagination-no-envelope-discard.mjs";
import paginationNoRawResponseData from "./eslint-rules/pagination-no-raw-response-data.mjs";
import noRawTailwindColors from "./eslint-rules/no-raw-tailwind-colors.mjs";
import typographyTokenFirst from "./eslint-rules/typography-token-first.mjs";
import formsMustUseHook from "./eslint-rules/forms-must-use-hook.mjs";
import componentNamingSuffix from "./eslint-rules/component-naming-suffix.mjs";
import statusMustUseStatusbadge from "./eslint-rules/status-must-use-statusbadge.mjs";
import mutationMustMarkLocal from "./eslint-rules/mutation-must-mark-local.mjs";
import drawerNoRounded from "./eslint-rules/drawer-no-rounded.mjs";
import controlsTokenHeight from "./eslint-rules/controls-token-height.mjs";
import noDirectDialogUsage from "./eslint-rules/no-direct-dialog-usage.mjs";
import entityViewGuards from "./eslint-rules/entity-view-guards.mjs";
import dateHandling from "./eslint-rules/date-handling.mjs";
import fsdNoCrossFeatureInternals from "./eslint-rules/fsd-no-cross-feature-internals.mjs";
import { NO_UNSAFE_ALLOWLIST_FILES } from "./eslint-rules/no-unsafe-allowlist.mjs";

const eslintConfig = defineConfig([...nextVitals, ...nextTs, globalIgnores([
  ".next/**",
  "out/**",
  "build/**",
  "next-env.d.ts",
]), // React Compiler is NOT enabled in this project, so the React Compiler
// compatibility warnings (TanStack Table useReactTable, react-hook-form,
// etc.) are pure noise. Keep enabled if React Compiler is adopted later.
{
  rules: {
    "react-hooks/incompatible-library": "off",
  },
}, // FSD boundary enforcement (eslint-plugin-boundaries v6)
{
  plugins: { boundaries },
  settings: {
    "boundaries/elements": [
      { type: "app",              pattern: "app/**/*" },
      { type: "feature-barrel",  pattern: "features/*/index.ts" },
      { type: "feature-internal",pattern: "features/*/**/*" },
      { type: "shared",          pattern: "components/shared/**/*" },
      { type: "ui",              pattern: "components/ui/**/*" },
      { type: "hooks",           pattern: "hooks/**/*" },
      { type: "lib",             pattern: "lib/**/*" },
    ],
    "boundaries/ignore": ["**/*.test.*", "**/*.spec.*"],
  },
  rules: {
    "boundaries/dependencies": ["error", {
      default: "allow",
      rules: [
        // app/ must not import feature internals — use barrel
        {
          from: { type: "app" },
          disallow: [{ to: { type: "feature-internal" } }],
          message: "app/ must import from features/[name]/index.ts barrel, not internals.",
        },
        // ui base stays generic — no app-specific imports
        {
          from: { type: "ui" },
          disallow: [
            { to: { type: "feature-internal" } },
            { to: { type: "feature-barrel" } },
            { to: { type: "app" } },
          ],
          message: "components/ui/ is Shadcn base — no app-specific imports.",
        },
        // shared components cannot touch lib/api — allow pure utils
        {
          from: { type: "shared" },
          disallow: [{ to: { type: "lib" } }],
          message: "Shared components must not import @/lib/api. Wrap in a hook.",
        },
        {
          from: { type: "shared" },
          allow: [{ to: { type: "lib", path: ["**/lib/utils/**", "**/lib/money.ts", "**/lib/errors.ts", "**/lib/form-widths.ts"] } }],
        },
      ],
    }],
  },
}, // Type safety — includes both syntax-only and type-aware rules
// The `languageOptions.parserOptions.projectService` enables type-aware
// linting for the no-unsafe-* rules. See https://typescript-eslint.io/getting-started/typed-linting
{
  files: ["**/*.ts", "**/*.tsx"],
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: [".storybook/*.ts"],
      },
    },
  },
  rules: {
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unsafe-assignment": "error",
    "@typescript-eslint/no-unsafe-call": "error",
    "@typescript-eslint/no-unsafe-member-access": "error",
    "@typescript-eslint/no-unsafe-return": "error",
    "@typescript-eslint/no-non-null-assertion": "warn",
    // `_name` marks an intentionally unused binding (rest-omit destructuring, mock signatures).
    "@typescript-eslint/no-unused-vars": ["warn", {
      "argsIgnorePattern": "^_",
      "varsIgnorePattern": "^_",
      "destructuredArrayIgnorePattern": "^_",
      "caughtErrorsIgnorePattern": "^_",
      "ignoreRestSiblings": true,
    }],
    "@typescript-eslint/consistent-type-imports": ["warn", {
      "prefer": "type-imports",
      "fixStyle": "inline-type-imports",
      "disallowTypeAnnotations": true,
    }],
  },
}, // Ratchet P1.6 — the no-unsafe-* rules above run at `error` globally; the
// files listed in the allowlist carry the legacy debt and are pinned back to `warn`. The
// guard test (lib/__tests__/no-unsafe.contract.test.ts) enforces that no file
// outside this list carries a violation and that counts never grow. Migrating
// a file = fixing its warnings and removing its entry from
// eslint-rules/no-unsafe-allowlist.mjs in the same change.
{
  files: NO_UNSAFE_ALLOWLIST_FILES,
  rules: {
    "@typescript-eslint/no-unsafe-assignment": "warn",
    "@typescript-eslint/no-unsafe-call": "warn",
    "@typescript-eslint/no-unsafe-member-access": "warn",
    "@typescript-eslint/no-unsafe-return": "warn",
  },
}, // Feature zero-any enforcement (error for clean features, warn for pending migration)
{
  files: ["features/**/*.ts", "features/**/*.tsx"],
  rules: {
    "@typescript-eslint/no-explicit-any": "error",
  },
},
{
  files: [
    "features/inventory/**/*.ts", "features/inventory/**/*.tsx",
    "features/contacts/**/*.ts", "features/contacts/**/*.tsx",
    "features/orders/**/*.ts", "features/orders/**/*.tsx",
    "features/_shared/transaction-drawer/drawerRegistry.tsx",
  ],
  rules: {
    "@typescript-eslint/no-explicit-any": "warn",
  },
}, // Test exceptions — override rules that would be too strict in test files
{
  files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"],
  rules: {
    "@typescript-eslint/no-non-null-assertion": "off",
    "@typescript-eslint/consistent-type-imports": "off",
    "@typescript-eslint/no-explicit-any": "off",
  },
}, // Belt-and-suspenders: block lib/api in components/ (catches cross-feature leaks too)
{
  files: ["components/**/*.ts", "components/**/*.tsx"],
  rules: {
    "no-restricted-imports": ["warn", {
      paths: [{
        name: "@/lib/api",
        message: "Components must not import @/lib/api directly. Extract to a feature hook.",
      }],
    }],
  },
}, // Barrel import enforcement for shared components
{
  files: ["**/*.ts", "**/*.tsx"],
  rules: {
    "@typescript-eslint/no-restricted-imports": ["error", {
      patterns: [
        {
          group: ["@/components/shared/*", "!@/components/shared"],
          message: "Import from the barrel (@/components/shared), not internal files.",
        }
      ]
    }]
  }
}, // Skeleton restriction for features/ (non-tsx) and app/
// Cross-feature internal imports are enforced by `fsd/no-cross-feature-internals`
// below: no-restricted-imports cannot merge across flat-config blocks and its
// static patterns cannot distinguish the owner feature from a foreign one.
{
  files: ["features/**/*.ts", "app/**/*.ts", "app/**/*.tsx"],
  ignores: ["features/**/skeletons/**"],
  rules: {
    "no-restricted-imports": ["error", {
      paths: [{
        name: "@/components/ui/skeleton",
        message: "Import skeleton components from @/components/shared barrel, not @/components/ui/skeleton directly.",
      }],
    }],
  },
}, // Layering: `features/notes` is a reusable wizard layer consumed by
// sales / purchasing / billing / orders. It must never import back into those
// features — callers inject the domain-specific pieces (steps, sidebars) via
// props / render props. Enforced with no-restricted-imports (boundaries cannot
// express per-feature rules with the shared element vocabulary used here).
{
  files: ["features/notes/**/*.ts", "features/notes/**/*.tsx"],
  rules: {
    "no-restricted-imports": ["error", {
      patterns: [
        {
          group: [
            "@/features/sales", "@/features/sales/*", "@/features/sales/**",
            "@/features/purchasing", "@/features/purchasing/*", "@/features/purchasing/**",
            "@/features/billing", "@/features/billing/*", "@/features/billing/**",
            "@/features/orders", "@/features/orders/*", "@/features/orders/**",
          ],
          message: "features/notes must not import sales/purchasing/billing/orders — inject that piece from the caller instead (render prop).",
        },
      ],
    }],
  },
}, // FSD invariants #3 and #5 — both live in custom rules because flat-config
// does not merge no-restricted-imports across blocks (a second block would
// clobber the TanStack restriction below, issue #176).
// #3: features/app/hooks/shared must not import another feature's internals.
// #5: components must not import @/lib/api directly (severity is `warn` during
// the FSD data-layer migration; bump to `error` when the count reaches 0).
{
  files: [
    "features/**/*.ts", "features/**/*.tsx",
    "app/**/*.ts", "app/**/*.tsx",
    "hooks/**/*.ts", "hooks/**/*.tsx",
    "components/shared/**/*.ts", "components/shared/**/*.tsx",
  ],
  plugins: {
    fsd: {
      rules: {
        "no-api-in-component": fsdNoApiInComponent,
        "no-cross-feature-internals": fsdNoCrossFeatureInternals,
      },
    },
  },
  rules: {
    "fsd/no-cross-feature-internals": "error",
    "fsd/no-api-in-component": "off",
  },
},
{
  files: ["features/*/components/**/*.ts", "features/*/components/**/*.tsx"],
  rules: {
    "fsd/no-api-in-component": "warn",
  },
},
// Pagination contract — see docs/20-contracts/pagination-contract.md
// 1. no-envelope-discard: bans `data.results || data` in api/ and hooks/.
//    Promoted from `warn` to `error` on 2026-05-23 after the global
//    violation count reached 0 (all 33 + 5 sites migrated). Any new
//    instance is a regression and blocks the build.
{
  files: ["features/*/api/**/*.ts", "features/*/hooks/**/*.ts",
    // Lookup hooks moved out of features (ADR-0181); the rest of hooks/ is not covered yet.
    "hooks/use{AccountSearch,CategoryList,ContactSearch,GroupSearch,ProductSearch,SaleOrderSearch,UserSearch,Variants,WarehouseList,WorkOrderSearch}.ts",
    "hooks/userPreferencesApi.ts"],
  plugins: {
    pagination: {
      rules: {
        "no-envelope-discard": paginationNoEnvelopeDiscard,
        "no-raw-response-data": paginationNoRawResponseData,
      },
    },
  },
  rules: {
    "pagination/no-envelope-discard": "error",
    "pagination/no-raw-response-data": "error",
  },
},
// UI component data fetching and formatting restrictions for shared/ui components
{
  files: ["components/**/*.tsx"],
  rules: {
    "no-restricted-imports": ["error", {
      paths: [
        {
          name: "@tanstack/react-query",
          importNames: ["useQuery", "useMutation", "useSuspenseQuery"],
          message: "React Query hooks must only be used within feature hooks (features/*/hooks/). Do not import them directly in components."
        },
      ]
    }],
    "no-restricted-syntax": ["warn",
      {
        selector: "CallExpression[callee.property.name='toLocaleString']",
        message: "Do not use .toLocaleString() for currency or quantities. Use <MoneyDisplay> or <QuantityDisplay> instead to ensure consistent UI across the app."
      },
      {
        selector: "JSXElement > JSXOpeningElement[name.name='button']",
        message: "Do not use native <button> elements. Use Shadcn <Button> or the <ActionButtons> primitives (SubmitButton, CancelButton, etc.) from @/components/shared instead."
      },
      {
        selector: "JSXElement[openingElement.name.name='Button'] JSXElement[openingElement.name.name='Loader2']",
        message: "Violación de Diseño Industrial: No inyecte Loader2 manualmente en Button. Utilice <SubmitButton loading={...}> (o <DangerButton loading={...}> para acciones destructivas)."
      },
      {
        // Row/card action anti-pattern: <Button>...<RegistryIcon/>...</Button>.
        // Matches when a Button has a child JSX whose name matches a ROW_ACTIONS icon (or known drift alias).
        // Legit icon buttons (Bell, X, Plus, ChevronLeft, Settings, etc.) are NOT flagged.
        // Internal renderers (DataCell.Action / IconButton) use a dynamic <Icon> child, so they are not matched.
        selector: "JSXElement[openingElement.name.name='Button']:has(JSXAttribute[name.name='size'][value.value='icon']) > JSXElement[openingElement.name.name=/^(Pencil|Edit|Edit2|Edit3|SquarePen|Trash|Trash2|Eye|FileText|Copy|Archive|ArchiveRestore|Banknote|DollarSign|Wallet|CreditCard|Truck|PackageCheck|Package|Ban|Lock|Unlock|LayoutDashboard|Share2|Printer|Download)$/]",
        message: "Row/card action anti-pattern. Use <DataCell.Action action=\"<key>\" /> (table) or <CardActions.Item action=\"<key>\" /> (card/kanban) from @/components/shared. See docs/20-contracts/component-row-actions.md (ROW_ACTIONS registry)."
      }
    ]
  }
},
// UI component data fetching, formatting, and skeleton restrictions for feature components
{
  files: ["features/**/*.tsx"],
  ignores: ["features/**/hooks/**", "features/**/api/**", "features/**/__tests__/**"],
  rules: {
    "no-restricted-imports": ["error", {
      paths: [
        {
          name: "@tanstack/react-query",
          importNames: ["useQuery", "useMutation", "useSuspenseQuery"],
          message: "React Query hooks must only be used within feature hooks (features/*/hooks/). Do not import them directly in components."
        },
        {
          name: "@/components/ui/skeleton",
          message: "Import skeleton components from @/components/shared barrel, not @/components/ui/skeleton directly.",
        },
      ]
    }],
    "no-restricted-syntax": ["warn",
      {
        selector: "CallExpression[callee.property.name='toLocaleString']",
        message: "Do not use .toLocaleString() for currency or quantities. Use <MoneyDisplay> or <QuantityDisplay> instead to ensure consistent UI across the app."
      },
      {
        selector: "JSXElement > JSXOpeningElement[name.name='button']",
        message: "Do not use native <button> elements. Use Shadcn <Button> or the <ActionButtons> primitives (SubmitButton, CancelButton, etc.) from @/components/shared instead."
      },
      {
        selector: "JSXElement[openingElement.name.name='Button'] JSXElement[openingElement.name.name='Loader2']",
        message: "Violación de Diseño Industrial: No inyecte Loader2 manualmente en Button. Utilice <SubmitButton loading={...}> (o <DangerButton loading={...}> para acciones destructivas)."
      },
      {
        // Row/card action anti-pattern: <Button>...<RegistryIcon/>...</Button>.
        // Matches when a Button has a child JSX whose name matches a ROW_ACTIONS icon (or known drift alias).
        // Legit icon buttons (Bell, X, Plus, ChevronLeft, Settings, etc.) are NOT flagged.
        // Internal renderers (DataCell.Action / IconButton) use a dynamic <Icon> child, so they are not matched.
        selector: "JSXElement[openingElement.name.name='Button']:has(JSXAttribute[name.name='size'][value.value='icon']) > JSXElement[openingElement.name.name=/^(Pencil|Edit|Edit2|Edit3|SquarePen|Trash|Trash2|Eye|FileText|Copy|Archive|ArchiveRestore|Banknote|DollarSign|Wallet|CreditCard|Truck|PackageCheck|Package|Ban|Lock|Unlock|LayoutDashboard|Share2|Printer|Download)$/]",
        message: "Row/card action anti-pattern. Use <DataCell.Action action=\"<key>\" /> (table) or <CardActions.Item action=\"<key>\" /> (card/kanban) from @/components/shared. See docs/20-contracts/component-row-actions.md (ROW_ACTIONS registry)."
      }
    ]
  }
},
// Exception for features/**/skeletons/**: may use @/components/ui/skeleton directly
{
  files: ["features/**/skeletons/**/*.tsx"],
  rules: {
    "no-restricted-imports": ["error", {
      paths: [
        {
          name: "@tanstack/react-query",
          importNames: ["useQuery", "useMutation", "useSuspenseQuery"],
          message: "React Query hooks must only be used within feature hooks (features/*/hooks/). Do not import them directly in components."
        },
      ]
    }],
  }
},
// Row/card action lint extended to top-level app/ pages, which may embed inline actions
// directly in route components instead of feature components.
{
  files: ["app/**/*.tsx"],
  rules: {
    "no-restricted-syntax": ["warn",
      {
        selector: "JSXElement[openingElement.name.name='Button']:has(JSXAttribute[name.name='size'][value.value='icon']) > JSXElement[openingElement.name.name=/^(Pencil|Edit|Edit2|Edit3|SquarePen|Trash|Trash2|Eye|FileText|Copy|Archive|ArchiveRestore|Banknote|DollarSign|Wallet|CreditCard|Truck|PackageCheck|Package|Ban|Lock|Unlock|LayoutDashboard|Share2|Printer|Download)$/]",
        message: "Row/card action anti-pattern. Use <DataCell.Action action=\"<key>\" /> or <CardActions.Item action=\"<key>\" /> from @/components/shared. See docs/20-contracts/component-row-actions.md."
      }
    ]
  }
}, // Raw Tailwind color detection — GOVERNANCE.md §3 rule 12
{
  files: ["**/*.tsx", "**/*.ts"],
  plugins: {
    tw: { rules: { "no-raw-color": noRawTailwindColors } },
  },
  rules: {
    // Promoted warn → error on 2026-05-30 (ADR 0029): the regex was repaired and
    // the violation count reached 0. Any new raw color / literal hex-rgb blocks the build.
    "tw/no-raw-color": "error",
  },
}, // Typography token-first — typography-scale.md (raw px sizes, arbitrary tracking, font-bold buttons)
{
  files: ["**/*.tsx", "**/*.ts"],
  plugins: {
    typography: { rules: { "token-first": typographyTokenFirst } },
  },
  rules: {
    "typography/token-first": "error",
  },
}, // Control heights come from roles — ADR-0142 D4 (warn until the literal inventory reaches 0)
{
  files: ["features/**/*.tsx", "components/**/*.tsx", "app/**/*.tsx"],
  plugins: {
    controls: { rules: { "token-height": controlsTokenHeight } },
  },
  rules: {
    "controls/token-height": "error",
  },
}, // Forms must use react-hook-form + zodResolver — GOVERNANCE.md §6 rule 29
{
  files: ["features/**/*.tsx", "features/**/*.ts", "components/**/*.tsx", "components/**/*.ts", "app/**/*.tsx"],
  plugins: {
    forms: { rules: { "must-use-hook": formsMustUseHook } },
  },
  rules: {
    "forms/must-use-hook": "warn",
  },
}, // Component naming suffix — naming-conventions.md §1.1
{
  files: ["features/*/components/**/*.tsx"],
  plugins: {
    naming: { rules: { "component-suffix": componentNamingSuffix } },
  },
  rules: {
    "naming/component-suffix": "warn",
  },
}, // Status must use StatusBadge — GOVERNANCE.md §4 rule 19
{
  files: ["features/**/*.tsx", "components/**/*.tsx", "app/**/*.tsx"],
  plugins: {
    status: { rules: { "must-use-statusbadge": statusMustUseStatusbadge } },
  },
  rules: {
    "status/must-use-statusbadge": "warn",
  },
}, // Mutation hooks must call markLocalMutation() — docs/20-contracts/hook-contracts.md Rule 2
{
  files: ["features/*/hooks/**/*.ts"],
  plugins: {
    mutation: { rules: { "must-mark-local": mutationMustMarkLocal } },
  },
  rules: {
    "mutation/must-mark-local": "warn",
  },
}, // }, // Edge panels are always square — ADR-0073 (Drawer/CollapsibleSheet, rounded-none)
{
  files: ["**/*.tsx"],
  plugins: {
    drawer: { rules: { "no-rounded": drawerNoRounded } },
  },
  rules: {
    "drawer/no-rounded": "error",
  },
},
// No direct DialogContent/SheetContent — ADR-0091 (use BaseModal/Drawer with SheetCloseButton)
{
  files: ["**/*.ts", "**/*.tsx"],
  plugins: {
    dialog: { rules: { "no-direct-usage": noDirectDialogUsage } },
  },
  rules: {
    "dialog/no-direct-usage": "error",
  },
},
// Entity view system guards — ADR-0087 §9, component-entity-view.md §9 — ADR-0087 §9, component-entity-view.md §9
{
  files: ["**/*.ts", "**/*.tsx"],
  plugins: {
    "entity-view": entityViewGuards,
  },
  rules: {
    "entity-view/no-legacy-presentation": "error",
    "entity-view/no-adhoc-format": "error",
    "entity-view/no-adhoc-table": "error",
    "entity-view/no-deep-import": "error",
  },
},
// Date handling guards — GOVERNANCE.md rule 47 (baseline 0 after remediation)
{
  files: ["**/*.ts", "**/*.tsx"],
  plugins: {
    dates: dateHandling,
  },
  rules: {
    "dates/no-date-only-ctor": "error",
    "dates/no-adhoc-date-format": "error",
  },
}, ...storybook.configs["flat/recommended"]]);

export default eslintConfig;
