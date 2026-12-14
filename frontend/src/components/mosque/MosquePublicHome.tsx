'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import cogoToast from '../../utils/cogoToast';

type MosqueSummary = {
  slug: string;
  name: string;
  address: string;
  city: string;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
};

type AssistantReply = {
  answer: string;
  nearbyMosques: MosqueSummary[];
};

type PositionLike = {
  coords: { latitude: number; longitude: number };
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export default function MosquePublicHome() {
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [mosques, setMosques] = useState<MosqueSummary[]>([]);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const [assistantError, setAssistantError] = useState('');
  const [assistantQuestionError, setAssistantQuestionError] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/mosque/public/settings', { cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result !== 'object' || !('aiAssistantEnabled' in result)
          || typeof result.aiAssistantEnabled !== 'boolean') {
          throw new Error(readMessage(result, 'সহকারীর সেটিংস লোড করা যায়নি।'));
        }
        return result.aiAssistantEnabled;
      })
      .then((enabled) => { if (active) setAiAssistantEnabled(enabled); })
      .catch((cause: unknown) => {
        if (active) {
          setAssistantError(cause instanceof Error ? cause.message : 'সহকারীর সেটিংস লোড করা যায়নি।');
        }
      });
    return () => { active = false; };
  }, []);

  async function searchMosques(
    searchQuery = query,
    searchCity = city,
    location = coordinates,
  ) {
    setSearching(true);
    setSearchError('');
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (searchCity.trim()) params.set('city', searchCity.trim());
      if (location) {
        params.set('lat', String(location.latitude));
        params.set('lng', String(location.longitude));
      }
      const response = await fetch(`/api/mosque/public/mosques?${params.toString()}`, {
        cache: 'no-store',
      });
      const data: unknown = await response.json();
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(readMessage(data, 'মসজিদ খোঁজার ফলাফল লোড করা যায়নি।'));
      }
      setMosques(data as MosqueSummary[]);
      cogoToast.success('মসজিদ খোঁজা সম্পন্ন হয়েছে।');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'মসজিদ খোঁজা যায়নি।';
      setSearchError(message);
      cogoToast.error(message);
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    setSearchError('');
    if (!navigator.geolocation) {
      const message = 'এই ব্রাউজারে অবস্থান শনাক্ত করা যায় না। শহর বা ঠিকানা দিয়ে খুঁজুন।';
      setSearchError(message);
      cogoToast.error(message);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position: PositionLike) => {
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setCoordinates(location);
        void searchMosques(query, city, location);
      },
      () => {
        const message = 'অবস্থান ব্যবহারের অনুমতি দেওয়া হয়নি। তবু শহর বা ঠিকানা দিয়ে খুঁজতে পারবেন।';
        setSearchError(message);
        cogoToast.error(message);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (question.trim().length < 2) {
      setAssistantQuestionError('কমপক্ষে ২টি অক্ষর লিখুন।');
      cogoToast.error('চিহ্নিত ঘরের তথ্য ঠিক করুন।');
      return;
    }
    setAssistantBusy(true);
    setAssistantQuestionError('');
    setAssistantError('');
    setReply(null);
    try {
      const response = await fetch('/api/mosque/public/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question.trim(),
          ...(coordinates ?? {}),
        }),
      });
      const data: unknown = await response.json();
      if (!response.ok || !data || typeof data !== 'object' || !('answer' in data)) {
        throw new Error(readMessage(data, 'সহকারী এই মুহূর্তে উত্তর দিতে পারেনি।'));
      }
      setReply(data as AssistantReply);
      cogoToast.success('সহকারীর উত্তর প্রস্তুত।');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'সহকারী এই মুহূর্তে উত্তর দিতে পারেনি।';
      setAssistantError(message);
      cogoToast.error(message);
    } finally {
      setAssistantBusy(false);
    }
  }

  function startVoiceInput() {
    const browserWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
    if (!Recognition) {
      const message = 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে প্রশ্নটি লিখুন।';
      setAssistantError(message);
      cogoToast.error(message);
      return;
    }
    const recognition = new Recognition();
    recognition.lang = 'bn-BD';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) setQuestion(transcript);
      setListening(false);
    };
    recognition.onerror = () => {
      const message = 'ভয়েস ইনপুট নেওয়া যায়নি। আবার চেষ্টা করুন অথবা প্রশ্নটি লিখুন।';
      setAssistantError(message);
      cogoToast.error(message);
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  }

  function speakAnswer() {
    if (!reply?.answer || !('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(reply.answer);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }

  return (
    <main className="mosque-home">
      <header className="mosque-nav">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <nav aria-label="প্রধান নেভিগেশন">
          <a href="#find-mosque">মসজিদ খুঁজুন</a>
          {aiAssistantEnabled && <a href="#assistant">এআই সহকারী</a>}
          <Link className="mosque-nav-cta" href="/login">মসজিদ ওয়ার্কস্পেস</Link>
        </nav>
      </header>

      <section className="mosque-hero">
        <div className="mosque-hero-copy">
          <p className="mosque-eyebrow">সংযুক্ত মসজিদি সমাজ</p>
          <h1>
            <span className="mosque-hero-title-primary">আপনার মসজিদ খুঁজুন।</span>
            <span className="mosque-hero-title-secondary">নিজের সমাজের সঙ্গে যুক্ত থাকুন।</span>
          </h1>
          <p className="mosque-hero-description">
            মসজিদের বিবরণ, জামাতের সময়সূচি, সামাজিক আয়োজন, যাওয়ার পথ এবং অনুদানের নির্ভরযোগ্য উপায় জানুন।
          </p>
          <div className="mosque-hero-actions">
            <a className="mosque-primary-button" href="#find-mosque">মসজিদ দেখুন</a>
            <Link className="mosque-secondary-button" href="/login">মসজিদ ওয়ার্কস্পেসে সাইন ইন করুন</Link>
          </div>
          <div className="mosque-hero-trust"><span>নামাজের সময়সূচি</span><span>সমাজের জন্য অনুদান</span><span>স্থানীয় আয়োজন</span></div>
        </div>
        <div className="mosque-hero-card" aria-label="মসজিদ ও সমাজের সেবা">
          <div className="mosque-hero-moon">☾</div>
          <p className="mosque-hero-card-kicker">আপনার সমাজের সব তথ্য এক জায়গায়</p>
          <h2>যে তথ্য সবাইকে একত্র করে।</h2>
          <div className="mosque-hero-card-row"><span>01</span><div><strong>কাছের মসজিদ খুঁজুন</strong><small>এলাকা বা মসজিদের নাম দিয়ে খুঁজুন</small></div></div>
          <div className="mosque-hero-card-row"><span>02</span><div><strong>সময় জেনে নিন</strong><small>যাচাইকৃত জামাতের সময় দেখুন</small></div></div>
          <div className="mosque-hero-card-row"><span>03</span><div><strong>নিশ্চিন্তে অনুদান দিন</strong><small>সরাসরি মসজিদে অনুদান দিন</small></div></div>
        </div>
      </section>

      <section className="mosque-section mosque-search-section" id="find-mosque">
        <div className="mosque-section-heading">
          <div><p className="mosque-eyebrow">তালিকায় খুঁজুন</p><h2>আপনার কাছের মসজিদ খুঁজুন</h2></div>
          <p>অনুমতি দিয়ে আপনার অবস্থান ব্যবহার করুন, অথবা মসজিদ, এলাকা ও শহর দিয়ে খুঁজুন।</p>
        </div>
        <form className="mosque-search-form" onSubmit={(event) => { event.preventDefault(); void searchMosques(); }}>
          <label><span>মসজিদ বা এলাকা</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="যেমন: মোহাম্মদপুর, রোড ৪" /></label>
          <label><span>শহর</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="যেমন: ঢাকা" /></label>
          <button className="mosque-primary-button" type="submit" disabled={searching}>{searching ? 'খোঁজা হচ্ছে…' : 'মসজিদ খুঁজুন'}</button>
          <button className="mosque-location-button" type="button" onClick={useMyLocation}>আমার অবস্থান ব্যবহার করুন</button>
        </form>
        {coordinates && <p className="mosque-location-note">কাছের ফলাফল দেখানো হচ্ছে। আপনার অবস্থান শুধু এই অনুসন্ধানে ব্যবহার করা হবে, সংরক্ষণ করা হবে না।</p>}
        {searchError && <p className="mosque-inline-error" role="alert">{searchError}</p>}
        {mosques.length > 0 ? (
          <div className="mosque-result-grid">
            {mosques.map((mosque) => <MosqueCard key={mosque.slug} mosque={mosque} />)}
          </div>
        ) : !searching && !searchError ? (
          <p className="mosque-empty-state">আপনার এলাকার প্রকাশিত মসজিদ খুঁজতে কোনো জায়গার নাম লিখুন।</p>
        ) : null}
      </section>

      {aiAssistantEnabled && <section className="mosque-section mosque-assistant-section" id="assistant">
        <div className="mosque-assistant-intro">
          <p className="mosque-eyebrow">Smart MosqueAI-কে জিজ্ঞাসা করুন</p>
          <h2>নিজের ভাষায় প্রশ্ন করুন।</h2>
          <p>কাছের মসজিদ খুঁজুন, প্রকাশিত জামাতের সময় জিজ্ঞেস করুন এবং যাওয়ার পথ দেখুন। সমর্থিত ব্রাউজারে ভয়েসে প্রশ্ন করা যাবে।</p>
          <div className="mosque-assistant-example">“মোহাম্মদপুর লিমিটেড রোড ৪-এর কাছে কোন মসজিদ? এশার জামাত কয়টায়?”</div>
        </div>
        <div className="mosque-assistant-card">
          <form noValidate onSubmit={askAssistant}>
            <label htmlFor="mosque-assistant-question">আপনার প্রশ্ন</label>
            <textarea
              id="mosque-assistant-question"
              rows={3}
              value={question}
              aria-invalid={Boolean(assistantQuestionError)}
              aria-describedby={assistantQuestionError ? 'mosque-assistant-question-error' : undefined}
              onChange={(event) => {
                setQuestion(event.target.value);
                setAssistantQuestionError('');
              }}
              placeholder="কাছের মসজিদ, যাওয়ার পথ বা জামাতের সময় সম্পর্কে জিজ্ঞাসা করুন…"
              required
              minLength={2}
            />
            {assistantQuestionError && (
              <span id="mosque-assistant-question-error" className="field-error" role="alert">
                {assistantQuestionError}
              </span>
            )}
            <div className="mosque-assistant-controls">
              <button type="button" className="mosque-location-button" onClick={startVoiceInput} disabled={listening}>{listening ? 'শুনছি…' : 'ভয়েসে বলুন'}</button>
              <button type="submit" className="mosque-primary-button" disabled={assistantBusy}>{assistantBusy ? 'ভাবছি…' : 'সহকারীকে জিজ্ঞাসা করুন'}</button>
            </div>
          </form>
          {assistantError && <p className="mosque-inline-error" role="alert">{assistantError}</p>}
          {reply && (
            <div className="mosque-assistant-answer" aria-live="polite">
              <div><strong>Smart MosqueAI</strong><button type="button" onClick={speakAnswer} className="mosque-speak-button">জোরে পড়ে শোনান</button></div>
              <p>{reply.answer}</p>
              {reply.nearbyMosques?.map((mosque) => <MosqueCard key={mosque.slug} mosque={mosque} />)}
            </div>
          )}
        </div>
      </section>}

      <footer className="mosque-footer">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <p>আরও ভালো তথ্য, আরও শক্তিশালী স্থানীয় সমাজ।</p>
      </footer>
    </main>
  );
}

function MosqueCard({ mosque }: { mosque: MosqueSummary }) {
  const directionUrl = mosque.latitude !== null && mosque.longitude !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${mosque.latitude},${mosque.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mosque.name}, ${mosque.address}, ${mosque.city}`)}`;
  return (
    <article className="mosque-result-card">
      <div className="mosque-card-mark" aria-hidden="true">☾</div>
      <div className="mosque-result-content">
        <p className="mosque-result-city">{mosque.city}{mosque.distanceKm !== null ? ` · ${mosque.distanceKm.toFixed(1)} কিমি দূরে` : ''}</p>
        <h3>{mosque.name}</h3>
        <p>{mosque.address}</p>
        <div className="mosque-result-actions">
          <Link href={`/mosques/${encodeURIComponent(mosque.slug)}`}>মসজিদের বিবরণ দেখুন</Link>
          <a href={directionUrl} target="_blank" rel="noreferrer">যাওয়ার পথ দেখুন</a>
        </div>
      </div>
    </article>
  );
}

function readMessage(value: unknown, fallback: string): string {
  if (value && typeof value === 'object' && 'message' in value && typeof value.message === 'string') {
    return value.message;
  }
  return fallback;
}
