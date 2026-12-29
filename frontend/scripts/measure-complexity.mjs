// Prints {"<file>::<function>": [<cyclomatic complexity>, …]} for every function above <limit>.
// Homonyms (anonymous callbacks of one component) share the key: one value each.
// Read by .github/scripts/complexity_ratchet.py (GOVERNANCE G63). Run from frontend/.
//
// Uses ESLint's own `complexity` rule without type information or inline disables, so an
// `eslint-disable` cannot hide a function.
import path from "node:path";
import process from "node:process";
import parser from "@typescript-eslint/parser";
import { ESLint } from "eslint";
import { builtinRules } from "eslint/use-at-your-own-risk";

const SOURCES = ["app", "components", "features", "hooks", "lib", "types"];
const NOT_SOURCE = ["**/__tests__/**", "**/*.test.*", "**/*.spec.*", "**/*.stories.*"];

const limit = Number(process.argv[2]);
if (!Number.isInteger(limit) || limit < 1) {
    console.error("Usage: node scripts/measure-complexity.mjs <limit>");
    process.exit(2);
}

const nameOf = (node) => node?.name ?? (node?.value === undefined ? undefined : String(node.value));

/** Own name of a node that names the code inside it, or undefined. */
function ownName(node) {
    if (/^(Function|Class)(Declaration|Expression)$/.test(node.type)) return nameOf(node.id);
    if (node.type === "VariableDeclarator") return nameOf(node.id);
    if (["Property", "MethodDefinition", "PropertyDefinition"].includes(node.type)) return nameOf(node.key);
    return undefined;
}

/** `Component.handler`: names from the outermost to the function; stable when lines move. */
function qualifiedName(node) {
    const names = [];
    for (let current = node; current; current = current.parent) {
        const name = ownName(current);
        if (name && names[0] !== name) names.unshift(name);
    }
    return names.join(".") || "(anonymous)";
}

const found = {};

const measure = {
    meta: { schema: [], messages: {} },
    create(context) {
        const file = path.relative(process.cwd(), context.filename).split(path.sep).join("/");
        return builtinRules.get("complexity").create(
            Object.create(context, {
                options: { value: [{ max: limit }] },
                report: {
                    value: ({ node, data }) => {
                        const key = `${file}::${qualifiedName(node)}`;
                        (found[key] ??= []).push(data.complexity);
                    },
                },
            }),
        );
    },
};

const eslint = new ESLint({
    overrideConfigFile: true,
    allowInlineConfig: false,
    overrideConfig: [
        {
            files: ["**/*.{ts,tsx}"],
            ignores: NOT_SOURCE,
            languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
            plugins: { local: { rules: { measure } } },
            rules: { "local/measure": "error" },
        },
    ],
});

const results = await eslint.lintFiles(SOURCES);
const broken = results.flatMap((r) => r.messages.map((m) => `${r.filePath}:${m.line} ${m.message}`));
if (broken.length > 0) {
    console.error(broken.join("\n"));
    process.exit(2);
}

console.log(JSON.stringify(found));
