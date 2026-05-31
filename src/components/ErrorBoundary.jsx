import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Component } from 'react';
export class ErrorBoundary extends Component {
    constructor() {
        super(...arguments);
        this.state = { hasError: false, message: '' };
    }
    static getDerivedStateFromError(err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        return { hasError: true, message };
    }
    componentDidCatch(err) {
        // Keep detailed error in console for debugging
        const stack = err instanceof Error ? err.stack : undefined;
        this.setState((prev) => ({ ...prev, stack }));
        console.error('ErrorBoundary caught:', err);
    }
    render() {
        if (this.state.hasError) {
            return (_jsxs("div", { style: { padding: 24, fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Arial' }, children: [_jsx("h2", { style: { fontSize: 18, fontWeight: 700, marginBottom: 8 }, children: this.props.fallbackTitle || 'Something went wrong' }), _jsxs("p", { style: { marginBottom: 12 }, children: [_jsx("b", { children: "Error:" }), " ", this.state.message] }), this.state.stack ? (_jsx("pre", { style: { whiteSpace: 'pre-wrap', background: '#f3f4f6', padding: 12, borderRadius: 8 }, children: this.state.stack })) : null] }));
        }
        return this.props.children;
    }
}
