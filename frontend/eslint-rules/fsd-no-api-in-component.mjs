/**
 * data-layer/no-api-outside (G31 / I4, ADR-0190)
 *
 * `@/lib/api` is importable only from the data layer: features/<…>/api.ts, features/<…>/api/**,
 * features/<…>/hooks/**, hooks/** and lib/**. Anywhere else only the AUTH_*_EVENT names may be
 * imported: they are event names, not the HTTP client.
 *
 * A custom rule and not `no-restricted-imports`: flat config overwrites that rule's options
 * between blocks that match the same files.
 */
const DATA_LAYER = [
    /^features\/.+\/api\.ts$/,
    /^features\/.+\/api\//,
    /^features\/.+\/hooks\//,
    /^hooks\//,
    /^lib\//,
];
const EVENT_NAME = /^AUTH_[A-Z_]+_EVENT$/;

// The client module itself, by alias or relative path. Siblings such as lib/api/entity-prefixes are not it.
const CLIENT = /^(@|\.{1,2}(\/\.\.)*)\/lib\/api(\/index)?(\.ts)?$/;

// Only named specifiers qualify: a default or namespace import is the client whatever it is called.
const onlyEventNames = (specifiers) =>
    specifiers?.length > 0 &&
    specifiers.every(
        (s) =>
            (s.type === 'ImportSpecifier' || s.type === 'ExportSpecifier') &&
            EVENT_NAME.test((s.imported ?? s.local)?.name ?? ''),
    );

const rule = {
    meta: {
        type: 'problem',
        docs: { description: 'Import @/lib/api only from the data layer (api and hooks).' },
        schema: [],
        messages: {
            noApi:
                '@/lib/api is importable only from the data layer. Move the call into features/<feature>/api/ and expose it via a hook in features/<feature>/hooks/.',
        },
    },
    create(context) {
        const root = `${context.cwd}/`;
        const file = context.filename.startsWith(root) ? context.filename.slice(root.length) : context.filename;
        if (DATA_LAYER.some((pattern) => pattern.test(file))) return {};

        const check = (node) => {
            if (!CLIENT.test(node.source?.value ?? '') || onlyEventNames(node.specifiers)) return;
            context.report({ node, messageId: 'noApi' });
        };
        return {
            ImportDeclaration: check,
            ImportExpression: check,
            ExportNamedDeclaration: check,
            ExportAllDeclaration: check,
        };
    },
};

export default rule;
