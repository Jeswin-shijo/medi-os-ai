import React from 'react';

/** An action's refusal, shown beside the button that was pressed. */
export const ActionError: React.FC<{ error: string | null }> = ({ error }) =>
  error ? (
    <p className="er-error" role="alert">
      {error}
    </p>
  ) : null;
