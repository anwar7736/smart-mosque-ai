import React from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faMinus, faPlus} from '@fortawesome/free-solid-svg-icons';

export default function MealQuantityStepper({id, label, value, invalid, disabled = false, onChange}) {
    const quantity = Number(value);
    const currentQuantity = Number.isFinite(quantity) ? Math.trunc(quantity) : 0;

    const adjustQuantity = (amount) => {
        const nextQuantity = Math.min(5, Math.max(0, currentQuantity + amount));
        onChange(String(nextQuantity));
    };

    return (
        <div className="meal-quantity-stepper">
            <button
                type="button"
                className="meal-quantity-stepper-button"
                onClick={() => adjustQuantity(-1)}
                disabled={disabled || currentQuantity <= 0}
                aria-label={`${label} এর পরিমাণ কমান`}
            >
                <FontAwesomeIcon icon={faMinus} aria-hidden="true" />
            </button>
            <input
                id={id}
                type="number"
                min="0"
                max="5"
                step="1"
                inputMode="numeric"
                aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-error` : undefined}
                disabled={disabled}
                className={`form-control meal-quantity-stepper-input${invalid ? ' is-invalid' : ''}`}
                onChange={(event) => onChange(event.target.value)}
                value={value}
            />
            <button
                type="button"
                className="meal-quantity-stepper-button"
                onClick={() => adjustQuantity(1)}
                disabled={disabled || currentQuantity >= 5}
                aria-label={`${label} এর পরিমাণ বাড়ান`}
            >
                <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            </button>
        </div>
    );
}
