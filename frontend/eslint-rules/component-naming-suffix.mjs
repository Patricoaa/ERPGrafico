/**
 * component-naming-suffix
 *
 * Enforces that React component files under features/ use a suffix that
 * matches their UI surface (Drawer, Modal, Sheet, Wizard, ClientView,
 * Report, View, Form, Step, Sidebar, Panel, Card, Selector, Provider, etc.).
 * ReportToolbar screens must end in `Report`, not `View` (ADR-0160).
 *
 * See naming-conventions.md S 1.1 — "Component suffix must match the surface."
 * See GOVERNANCE.md S 2 rule 11.
 *
 * Files that are NOT checked:
 *   - test files
 *   - index.ts / index.tsx
 *   - files under forms/ directories (forms are surface-less)
 *   - files under skeletons/
 *
 * Severity is `warn` during migration. Existing violations are known debt
 * documented in naming-conventions.md S 7.
 */

const ALLOWED_SUFFIXES = [
  // From naming-conventions.md §1.1
  'Drawer', 'Modal', 'Sheet', 'Wizard', 'View', 'Form',
  'Step', 'Sidebar', 'Panel', 'Card', 'Selector',
  'Provider', 'Management',
  // Expanded for existing patterns
  'Phase', 'KPI', 'KPIs', 'Manager', 'Editor', 'Builder',
  'Shell', 'Columns', 'Info', 'Preview', 'Breadcrumbs',
  'Hub', 'Dashboard', 'Tabs', 'Dialog', 'Flow', 'Report',
  'Settings', 'Actions', 'Cart', 'Bell', 'Inbox',
  // Common UI surface suffixes (naming-conventions.md §1.1 audit 2026-07)
  'Tab', 'Section', 'Header', 'Bar', 'Table', 'Upload', 'Layout',
  'Timeline', 'Kanban', 'Banner', 'Footer', 'Notice',
  'Item', 'Category', 'Control', 'Toggle', 'Summary', 'Button', 'Feedback',
  'Skeleton', 'Results', 'Detail', 'Activity',
  // Surface-less semantic parts (ADR-0182, naming-conventions.md §1.1)
  'Choice', 'Cell', 'Row', 'List', 'Toolbar', 'EmptyState', 'Badge', 'Link',
  'History', 'Screen', 'Stepper',
];

/** Only PascalCase names are components; `formatDuration`, `touchRow`... are helpers. */
const isComponentName = (name) => /^[A-Z]/.test(name);

/** Redundant with the surface they render (naming-conventions.md §1.1 rule 4). */
const BANNED_SUFFIXES = ['FormModal', 'FormDrawer'];
const isBanned = (name) => isComponentName(name) && BANNED_SUFFIXES.some(s => name.endsWith(s));

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Component file export must end with an allowed surface suffix (Drawer, Modal, Sheet, etc.). See naming-conventions.md §1.1.',
    },
    schema: [],
    messages: {
      bannedSuffix:
        'Component "{{ name }}": FormModal and FormDrawer are prohibited. Name it after the surface (…Drawer, …Modal). See naming-conventions.md §1.1.',
      missingSuffix:
        'Component "{{ name }}" should end with a surface suffix (Drawer, Modal, Sheet, etc.). See naming-conventions.md §1.1.',
    },
  },
  create(context) {
    const filename = context.filename;

    if (filename.includes('.test.') || filename.includes('.spec.') || !filename.endsWith('.tsx')) return {};

    // Banned suffixes apply to every .tsx file, however the component is exported.
    const reportBanned = (node, names) => {
      const name = names.find((n) => n && isBanned(n));
      if (name) context.report({ node, messageId: 'bannedSuffix', data: { name } });
      return Boolean(name);
    };
    const banned = (node) => {
      const declaration = node.declaration;
      return reportBanned(node, [
        declaration?.id?.name,
        ...(declaration?.declarations?.map((d) => d.id?.name) ?? []),
        ...(node.specifiers?.map((s) => s.exported?.name) ?? []),
        declaration?.type === 'Identifier' ? declaration.name : null,
        ...(declaration?.type === 'CallExpression' ? declaration.arguments.map((a) => a.name) : []),
      ]);
    };
    const bannedOnly = { ExportDefaultDeclaration: banned, ExportNamedDeclaration: banned };

    // The surface suffix is only required under features/<feature>/components/.
    if (filename.endsWith('/index.tsx') || !/(^|\/)features\/[^/]+\/components\//.test(filename)) {
      return bannedOnly;
    }

    // Skip known surface-less directories
    if (
      filename.includes('/components/forms/') ||
      filename.includes('/components/skeletons/')
    ) return bannedOnly;

    // Extract the expected component name from the filename
    const basename = filename.split('/').pop().replace('.tsx', '');
    const isStepPrefix = /^Step\d+_/.test(basename);
    const hasSuffix = ALLOWED_SUFFIXES.some(s => basename.endsWith(s));

    return {
      ExportDefaultDeclaration(node) {
        if (banned(node) || isStepPrefix) return;
        if (hasSuffix) return;

        let name = null;
        if (node.declaration?.type === 'FunctionDeclaration' && node.declaration.id?.name) {
          name = node.declaration.id.name;
        } else if (
          node.declaration?.type === 'VariableDeclaration' &&
          node.declaration.declarations[0]?.id?.name
        ) {
          name = node.declaration.declarations[0].id.name;
        }

        if (name && isComponentName(name) && !ALLOWED_SUFFIXES.some(s => name.endsWith(s))) {
          context.report({
            node,
            messageId: 'missingSuffix',
            data: { name },
          });
        }
      },

      ExportNamedDeclaration(node) {
        if (banned(node) || isStepPrefix) return;
        if (hasSuffix) return;

        if (node.declaration?.type === 'FunctionDeclaration' && node.declaration.id?.name) {
          const name = node.declaration.id.name;
          if (isComponentName(name) && !ALLOWED_SUFFIXES.some(s => name.endsWith(s))) {
            context.report({
              node,
              messageId: 'missingSuffix',
              data: { name },
            });
          }
        }
      },
    };
  },
};

export default rule;
