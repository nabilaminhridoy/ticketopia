"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-url";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/primitives";
import { COUNTRIES, DOC_NAMES, NUMBER_RULES, ageOn, allowedDocTypes, needsBack, needsDates } from "@/lib/kyc";

type Selfie = { blob: Blob; url: string; latitude: number; longitude: number; accuracy: number; token: string };

export function KycForm({ name, dateOfBirth, rejected }: { name: string; dateOfBirth: string | null; rejected?: boolean }) {
  const router = useRouter();
  const [step, setStep] = React.useState(1);
  const [nationality, setNationality] = React.useState("BD");
  const [chosen, setChosen] = React.useState("");
  const [number, setNumber] = React.useState("");
  const [issueDate, setIssueDate] = React.useState("");
  const [expiryDate, setExpiryDate] = React.useState("");
  const [front, setFront] = React.useState<File | null>(null);
  const [back, setBack] = React.useState<File | null>(null);
  const [selfie, setSelfie] = React.useState<Selfie | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  if (!dateOfBirth) {
    return <Alert tone="amber">Add your date of birth first in <Link href="/user/dashboard/profile" className="font-semibold underline">your profile</Link>.</Alert>;
  }
  if (done) return <Alert tone="green">Identity verification submitted.</Alert>;

  const types = allowedDocTypes(nationality, ageOn(new Date(dateOfBirth)));
  const docType = types.includes(chosen) ? chosen : types[0];
  const doc = DOC_NAMES[docType];
  const today = new Date().toISOString().slice(0, 10);

  async function submit() {
    if (!selfie || !front) return;
    const body = new FormData();
    const values = { nationality, docType, docNumber: number, latitude: String(selfie.latitude), longitude: String(selfie.longitude), accuracy: String(selfie.accuracy), selfieToken: selfie.token, ...(needsDates(docType) ? { issueDate, expiryDate } : {}) };
    Object.entries(values).forEach(([k, v]) => body.set(k, v));
    body.set("docFront", front);
    if (needsBack(docType) && back) body.set("docBack", back);
    body.set("selfie", new File([selfie.blob], "selfie.jpg", { type: "image/jpeg" }));
    setBusy(true);
    setError(null);
    try {
      const json = await (await apiFetch("/api/kyc", { method: "POST", body })).json();
      if (json.ok) { setDone(true); router.refresh(); }
      else setError(json.error ?? "Submission failed");
    } catch {
      setError("Network error. Please try again.");
    }
    setBusy(false);
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setError(null); if (step < 3) setStep(step + 1); else submit(); }}>
      <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
        {["Details", "Documents", "Live Selfie"].map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? "step" : undefined} className={`border-t-4 pt-2 text-xs font-semibold ${step >= i + 1 ? "border-brand-600 text-ink" : "border-slate-200 text-slate-500"}`}>{label}</li>
        ))}
      </ol>
      {rejected && <Alert tone="red">Your previous submission was rejected. Please send clear documents.</Alert>}
      {error && <Alert tone="red">{error}</Alert>}

      {step === 1 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" hint="As per NID, Driving License, Birth Certificate or Passport. Change it in your profile."><Input value={name} readOnly /></Field>
          <Field label="Date of Birth" hint="As per your document. Change it in your profile."><Input type="date" value={dateOfBirth} readOnly /></Field>
          <Field label="Nationality" required>
            <Select value={nationality} onChange={(e) => { setNationality(e.target.value); setNumber(""); setBack(null); }}>
              {Object.entries(COUNTRIES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </Select>
          </Field>
          <Field label="Document Type" required>
            <Select value={docType} onChange={(e) => { setChosen(e.target.value); setNumber(""); setBack(null); }}>
              {types.map((t) => <option key={t} value={t}>{DOC_NAMES[t]}</option>)}
            </Select>
          </Field>
          <Field label={`${doc} Number`} required hint={NUMBER_RULES[docType].hint}>
            <Input required value={number} onChange={(e) => setNumber(e.target.value.trim())} pattern={NUMBER_RULES[docType].pattern} title={NUMBER_RULES[docType].hint} />
          </Field>
          {needsDates(docType) && (
            <>
              <Field label="Issue Date" required><Input type="date" required max={today} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
              <Field label="Expiry Date" required><Input type="date" required min={today} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></Field>
            </>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <DocFile label={`${doc} Front`} file={front} onPick={setFront} />
          {needsBack(docType) && <DocFile label={`${doc} Back`} file={back} onPick={setBack} />}
        </div>
      )}

      {step === 3 && <LiveSelfie selfie={selfie} onCapture={setSelfie} onError={setError} />}

      <div className="flex gap-2">
        {step > 1 && <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < 3 ? <Button type="submit">Next</Button> : <Button type="submit" disabled={!selfie || busy}>{busy ? "Sending…" : "Submit for review"}</Button>}
      </div>
    </form>
  );
}

function DocFile({ label, file, onPick }: { label: string; file: File | null; onPick: (f: File | null) => void }) {
  return (
    <div>
      <Field label={label} required hint="JPEG, PNG, WebP or PDF, up to 8 MB">
        <Input type="file" required={!file} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
      </Field>
      {file && <p className="mt-1 text-xs text-slate-500" data-no-translate>{file.name}</p>}
    </div>
  );
}

/** Camera only: there is no file picker. Location is captured together with the photo. */
function LiveSelfie({ selfie, onCapture, onError }: { selfie: Selfie | null; onCapture: (s: Selfie | null) => void; onError: (m: string | null) => void }) {
  const video = React.useRef<HTMLVideoElement>(null);
  const stream = React.useRef<MediaStream | null>(null);
  const meta = React.useRef<Omit<Selfie, "blob" | "url"> | null>(null);
  const [live, setLive] = React.useState(false);
  const [starting, setStarting] = React.useState(false);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); };
  React.useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    onError(null);
    onCapture(null);
    setStarting(true);
    try {
      const where = await new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 15000 }));
      const json = await (await apiFetch("/api/kyc")).json();
      if (!json.ok) throw new Error(json.error);
      meta.current = { latitude: where.coords.latitude, longitude: where.coords.longitude, accuracy: where.coords.accuracy, token: json.data.selfieToken };
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 } }, audio: false });
      video.current!.srcObject = stream.current;
      await video.current!.play();
      setLive(true);
    } catch {
      stop();
      onError("Allow both camera and location access, then try again.");
    }
    setStarting(false);
  }

  function capture() {
    const v = video.current!;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob || !meta.current) return;
      onCapture({ blob, url: URL.createObjectURL(blob), ...meta.current });
      stop();
    }, "image/jpeg", 0.9);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">Look straight at the camera in good light. Your GPS location is saved with the photo for review.</p>
      <video ref={video} playsInline muted aria-label="Camera preview" className={`aspect-[4/3] w-full max-w-sm -scale-x-100 rounded-xl bg-slate-100 object-cover ${live ? "" : "hidden"}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {selfie && <img src={selfie.url} alt="Your live selfie" className="w-full max-w-sm rounded-xl" />}
      {live ? <Button type="button" onClick={capture}>Take photo</Button>
        : <Button type="button" variant="outline" onClick={start} disabled={starting}>{starting ? "Starting…" : selfie ? "Retake" : "Start camera"}</Button>}
    </div>
  );
}
