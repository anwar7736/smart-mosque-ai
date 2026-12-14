'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faPen, faXmark } from '@fortawesome/free-solid-svg-icons';

export default function SupportMessageActions({
  editing,
  disabled,
  onEdit,
  onSave,
  onCancel,
}: {
  editing: boolean;
  disabled: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="support-messenger-message-actions">
      {editing ? (
        <>
          <button type="button" onClick={onSave} disabled={disabled} aria-label="বার্তা সংরক্ষণ করুন" title="বার্তা সংরক্ষণ করুন">
            <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
          </button>
          <button type="button" onClick={onCancel} disabled={disabled} aria-label="সম্পাদনা বাতিল করুন" title="সম্পাদনা বাতিল করুন">
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </>
      ) : (
        <button type="button" onClick={onEdit} disabled={disabled} aria-label="বার্তা সম্পাদনা করুন" title="বার্তা সম্পাদনা করুন">
          <FontAwesomeIcon icon={faPen} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
