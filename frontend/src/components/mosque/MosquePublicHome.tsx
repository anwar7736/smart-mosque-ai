'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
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
        throw new Error(readMessage(data, 'Could not load mosque search results.'));
      }
      setMosques(data as MosqueSummary[]);
      cogoToast.success('Mosque search completed.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not search mosques.';
      setSearchError(message);
      cogoToast.error(message);
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    setSearchError('');
    if (!navigator.geolocation) {
      const message = 'Location is not supported by this browser. Search by city or address instead.';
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
        const message = 'Location permission was not granted. You can still search by city or address.';
        setSearchError(message);
        cogoToast.error(message);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (question.trim().length < 2) {
      setAssistantQuestionError('Enter at least 2 characters.');
      cogoToast.error('Please correct the highlighted field.');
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
        throw new Error(readMessage(data, 'The assistant could not answer right now.'));
      }
      setReply(data as AssistantReply);
      cogoToast.success('Assistant response is ready.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The assistant could not answer right now.';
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
      const message = 'Voice input is not supported in this browser. Please type your question.';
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
      const message = 'Voice input could not be captured. Please try again or type your question.';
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
        <nav aria-label="Main navigation">
          <a href="#find-mosque">Find a mosque</a>
          <a href="#assistant">AI assistant</a>
          <Link className="mosque-nav-cta" href="/login">Mosque workspace</Link>
        </nav>
      </header>

      <section className="mosque-hero">
        <div className="mosque-hero-copy">
          <p className="mosque-eyebrow">A connected mosque community</p>
          <h1>Find your mosque.<br /><span>Stay close to your community.</span></h1>
          <p className="mosque-hero-description">
            Explore mosque details, Jamaat schedules, community events, directions, and trusted ways to give.
          </p>
          <div className="mosque-hero-actions">
            <a className="mosque-primary-button" href="#find-mosque">Explore mosques</a>
            <Link className="mosque-secondary-button" href="/login">Sign in to your mosque</Link>
          </div>
          <div className="mosque-hero-trust"><span>Prayer schedules</span><span>Community giving</span><span>Local events</span></div>
        </div>
        <div className="mosque-hero-card" aria-label="Mosque community services">
          <div className="mosque-hero-moon">☾</div>
          <p className="mosque-hero-card-kicker">One place for your community</p>
          <h2>Information that brings people together.</h2>
          <div className="mosque-hero-card-row"><span>01</span><div><strong>Find nearby</strong><small>Search by location or mosque name</small></div></div>
          <div className="mosque-hero-card-row"><span>02</span><div><strong>Know the schedule</strong><small>See verified Jamaat times</small></div></div>
          <div className="mosque-hero-card-row"><span>03</span><div><strong>Give with confidence</strong><small>Donate directly through the mosque</small></div></div>
        </div>
      </section>

      <section className="mosque-section mosque-search-section" id="find-mosque">
        <div className="mosque-section-heading">
          <div><p className="mosque-eyebrow">Search directory</p><h2>Find a mosque near you</h2></div>
          <p>Use your location with permission, or search by mosque, area, and city.</p>
        </div>
        <form className="mosque-search-form" onSubmit={(event) => { event.preventDefault(); void searchMosques(); }}>
          <label><span>Mosque or area</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Mohammadpur, Road 4" /></label>
          <label><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Dhaka" /></label>
          <button className="mosque-primary-button" type="submit" disabled={searching}>{searching ? 'Searching…' : 'Search mosques'}</button>
          <button className="mosque-location-button" type="button" onClick={useMyLocation}>Use my location</button>
        </form>
        {coordinates && <p className="mosque-location-note">Showing nearest results. Your location is only used for this search and is not saved.</p>}
        {searchError && <p className="mosque-inline-error" role="alert">{searchError}</p>}
        {mosques.length > 0 ? (
          <div className="mosque-result-grid">
            {mosques.map((mosque) => <MosqueCard key={mosque.slug} mosque={mosque} />)}
          </div>
        ) : !searching && !searchError ? (
          <p className="mosque-empty-state">Search for a place to discover published mosques in your area.</p>
        ) : null}
      </section>

      <section className="mosque-section mosque-assistant-section" id="assistant">
        <div className="mosque-assistant-intro">
          <p className="mosque-eyebrow">Ask Smart MosqueAI</p>
          <h2>Ask in your own words.</h2>
          <p>Find a nearby mosque, ask about its published Jamaat times, and get directions. Voice input is available in supported browsers.</p>
          <div className="mosque-assistant-example">“Mohammadpur Limited Road 4-er kachhe kon masjid? Eshar Jamaat koytay?”</div>
        </div>
        <div className="mosque-assistant-card">
          <form noValidate onSubmit={askAssistant}>
            <label htmlFor="mosque-assistant-question">Your question</label>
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
              placeholder="Ask about nearby mosques, directions, or Jamaat times…"
              required
              minLength={2}
            />
            {assistantQuestionError && (
              <span id="mosque-assistant-question-error" className="field-error" role="alert">
                {assistantQuestionError}
              </span>
            )}
            <div className="mosque-assistant-controls">
              <button type="button" className="mosque-location-button" onClick={startVoiceInput} disabled={listening}>{listening ? 'Listening…' : 'Use voice'}</button>
              <button type="submit" className="mosque-primary-button" disabled={assistantBusy}>{assistantBusy ? 'Thinking…' : 'Ask assistant'}</button>
            </div>
          </form>
          {assistantError && <p className="mosque-inline-error" role="alert">{assistantError}</p>}
          {reply && (
            <div className="mosque-assistant-answer" aria-live="polite">
              <div><strong>Smart MosqueAI</strong><button type="button" onClick={speakAnswer} className="mosque-speak-button">Read aloud</button></div>
              <p>{reply.answer}</p>
              {reply.nearbyMosques?.map((mosque) => <MosqueCard key={mosque.slug} mosque={mosque} />)}
            </div>
          )}
        </div>
      </section>

      <footer className="mosque-footer">
        <Link href="/" className="mosque-brand"><span aria-hidden="true">☾</span> Smart MosqueAI</Link>
        <p>Better information. Stronger local communities.</p>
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
        <p className="mosque-result-city">{mosque.city}{mosque.distanceKm !== null ? ` · ${mosque.distanceKm.toFixed(1)} km away` : ''}</p>
        <h3>{mosque.name}</h3>
        <p>{mosque.address}</p>
        <div className="mosque-result-actions">
          <Link href={`/mosques/${encodeURIComponent(mosque.slug)}`}>View mosque details</Link>
          <a href={directionUrl} target="_blank" rel="noreferrer">Get directions</a>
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
