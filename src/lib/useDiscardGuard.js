import { useState } from 'react';

/**
 * Asks before a form with unsaved changes is closed by Escape, the backdrop or
 * the close button. Render a ConfirmDialog while `asking` is true.
 */
export function useDiscardGuard(dirty, onClose) {
    const [asking, setAsking] = useState(false);
    return {
        asking,
        requestClose: () => (dirty ? setAsking(true) : onClose()),
        keepEditing: () => setAsking(false),
    };
}
