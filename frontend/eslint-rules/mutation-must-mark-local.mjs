const rule = {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'useMutation with onSuccess must call markLocalMutation() to notify the local mutation tracker for realtime cache invalidation. See docs/20-contracts/hook-contracts.md Rule 2.',
        },
        schema: [],
        messages: {
            missing:
                'useMutation with onSuccess must include a call to markLocalMutation() as the first statement to notify the local mutation tracker. See docs/20-contracts/hook-contracts.md Rule 2.',
        },
    },
    create(context) {
        function isMarkLocalMutationCall(node) {
            if (node.type !== 'ExpressionStatement' || node.expression.type !== 'CallExpression') {
                return false;
            }
            const callee = node.expression.callee;
            return callee.type === 'Identifier' && callee.name === 'markLocalMutation';
        }

        // Helpers of the same file (`const invalidate = () => { markLocalMutation(); ... }`)
        // count as marking when `onSuccess` is, or calls, one of them.
        const markingHelpers = new Set();
        const mutations = [];

        function calledName(stmt) {
            if (stmt.type !== 'ExpressionStatement' || stmt.expression.type !== 'CallExpression') return null;
            const callee = stmt.expression.callee;
            return callee.type === 'Identifier' ? callee.name : null;
        }

        function marks(stmt) {
            if (stmt.type === 'TryStatement') return stmt.block.body.some(marks);
            return isMarkLocalMutationCall(stmt) || markingHelpers.has(calledName(stmt));
        }

        function registerHelper(name, fn) {
            if (fn?.body?.type === 'BlockStatement' && fn.body.body.some(isMarkLocalMutationCall)) {
                markingHelpers.add(name);
            }
        }

        return {
            FunctionDeclaration(node) {
                if (node.id) registerHelper(node.id.name, node);
            },
            VariableDeclarator(node) {
                if (node.id.type === 'Identifier') registerHelper(node.id.name, node.init);
            },
            'Program:exit'() {
                mutations.forEach(check);
            },
            CallExpression(node) {
                mutations.push(node);
            },
        };

        function check(node) {
                if (node.callee.type !== 'Identifier' || node.callee.name !== 'useMutation') {
                    return;
                }
                const opts = node.arguments[0];
                if (!opts || opts.type !== 'ObjectExpression') return;

                const onSuccessProp = opts.properties.find(
                    (p) =>
                        p.type === 'Property' &&
                        p.key.type === 'Identifier' &&
                        p.key.name === 'onSuccess',
                );
                if (!onSuccessProp) return;

                const fn = onSuccessProp.value;
                if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression')) {
                    return;
                }

                const body = fn.body;
                if (body.type === 'CallExpression') {
                    if (
                        body.callee.type === 'Identifier' &&
                        (body.callee.name === 'markLocalMutation' || markingHelpers.has(body.callee.name))
                    ) {
                        return;
                    }
                    context.report({ node: onSuccessProp, messageId: 'missing' });
                    return;
                }

                if (body.type === 'BlockStatement' && !body.body.some(marks)) {
                    context.report({ node: onSuccessProp, messageId: 'missing' });
                }
        }
    },
};

export default rule;
