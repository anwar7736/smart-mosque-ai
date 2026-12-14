import React from 'react';

export default function TokenCard({shopName, name, tokenNo, email, phone, regDate, photo}) {
    return (
        <article className="token-card">
            <header className="token-card-header">
                <div className="token-card-mark" aria-hidden="true">C</div>
                <div>
                    <p className="token-card-eyebrow">মসজিদ সদস্য</p>
                    <h2>{shopName || 'Smart MosqueAI'}</h2>
                </div>
            </header>

            <div className="token-card-profile">
                {photo ? (
                    <img src={photo} className="token-card-photo" alt={`${name || 'সদস্য'} profile`} />
                ) : (
                    <div className="token-card-photo token-card-placeholder" aria-hidden="true">
                        {name ? name.trim().charAt(0).toUpperCase() : 'M'}
                    </div>
                )}
                <div>
                    <p className="token-card-eyebrow">সদস্যের নাম</p>
                    <h3>{name || 'সদস্য'}</h3>
                </div>
            </div>

            <dl className="token-card-details">
                <div>
                    <dt>ইমেইল ঠিকানা</dt>
                    <dd>{email || '—'}</dd>
                </div>
                <div>
                    <dt>ফোন নম্বর</dt>
                    <dd>{phone || '—'}</dd>
                </div>
                <div>
                    <dt>নিবন্ধনের তারিখ</dt>
                    <dd>{regDate || '—'}</dd>
                </div>
            </dl>

            <div className="token-number">
                <span>টোকেন নম্বর</span>
                <strong>{tokenNo || '—'}</strong>
            </div>
        </article>
    );
}
