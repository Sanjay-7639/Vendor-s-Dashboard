import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cable } from 'lucide-react';
import { lineReader, parseReading } from './readings';

function Device({ kind, scope, apply }) {
  const analyzer = kind === 'analyzer';
  const name = analyzer ? 'Ekomilk analyzer' : 'Weighing scale';
  const [rate, setRate] = useState('');
  const [state, setState] = useState('off');
  const [note, setNote] = useState('');
  const [sample, setSample] = useState(null);
  const connection = useRef(null);
  const capture = useRef(null);
  const mounted = useRef(false);

  function clearReading() {
    clearTimeout(capture.current?.timer);
    capture.current = null;
    setSample(null);
    setNote('');
  }

  async function disconnect() {
    const session = connection.current;
    connection.current = null;
    clearTimeout(capture.current?.timer);
    capture.current = null;
    if (mounted.current) {
      setSample(null);
      setState('off');
      setNote('');
    }
    await session?.reader?.cancel().catch(() => {});
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    // Stop the old sample before the operator can start a new vendor or shift.
    const old = capture.current;
    if (old) {
      clearTimeout(old.timer);
      capture.current = null;
    }
    const timer = setTimeout(() => {
      if (!capture.current) {
        setSample(null);
        setNote('');
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [scope]);

  useEffect(() => {
    function visibility() {
      if (document.hidden) clearReading();
    }
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);

  async function connect() {
    if (connection.current || !rate) return;
    const session = {};
    connection.current = session;
    setState('opening');
    setNote('');
    let port;
    let opened = false;
    let failure = 'Device disconnected.';
    try {
      port = await navigator.serial.requestPort();
      if (connection.current !== session) return;
      await port.open({ baudRate: Number(rate), dataBits: 8, parity: 'none', stopBits: 1 });
      opened = true;
      if (connection.current !== session) return;
      session.reader = port.readable.getReader();
      setState('on');
      while (connection.current === session) {
        const { value, done } = await session.reader.read();
        if (done) break;
        if (connection.current === session) capture.current?.feed(value);
      }
    } catch (error) {
      failure = error.name === 'NotFoundError' ? 'No port selected.' :
        'Cannot read this port. Check the cable, speed and whether another program uses it.';
    } finally {
      session.reader?.releaseLock();
      if (opened) await port.close().catch(() => {});
      if (connection.current === session && mounted.current) {
        connection.current = null;
        clearReading();
        setState('off');
        setNote(failure);
      }
    }
  }

  function read() {
    clearReading();
    const round = { previous: null, count: 0 };
    capture.current = round;
    setNote('Waiting for a new reading…');
    round.timer = setTimeout(() => {
      if (capture.current !== round) return;
      clearReading();
      setNote('Reading expired. Capture a fresh sample.');
    }, 90000);
    round.feed = lineReader(line => {
      if (capture.current !== round || !round.feed) return;
      const result = line && parseReading(kind, line);
      if (!result) {
        round.count = 0;
        if (!round.warned) setNote('Unrecognized output. Check the format and speed or use manual entry.');
        round.warned = true;
        return;
      }
      if (!analyzer && !result.stable) {
        const key = result.value + result.unit;
        round.count = round.previous === key ? round.count + 1 : 1;
        round.previous = key;
        if (round.count < 3) {
          setNote('Waiting for three matching weights…');
          return;
        }
      }
      round.feed = null;
      setNote('');
      setSample({ ...result, scope });
    });
  }

  const ready = sample && sample.scope === scope;
  const weightOnly = ready && !analyzer && sample.unit !== 'L';
  return (
    <div className="machine">
      <strong>{name}</strong>
      <div className="machine-controls">
        {state === 'off' && <select value={rate} aria-label={name + ' baud rate'} onChange={e => setRate(e.target.value)}>
          <option value="">Baud rate</option>
          {[1200,2400,4800,9600,19200,38400,57600,115200].map(n => <option key={n}>{n}</option>)}
        </select>}
        {state === 'on' && <button type="button" disabled={!scope} onClick={read}>Read</button>}
        <button type="button" disabled={!rate || state === 'opening'} onClick={state === 'on' ? disconnect : connect}>
          {state === 'on' ? 'Disconnect' : state === 'opening' ? 'Opening…' : 'Connect'}
        </button>
      </div>
      <div role="status">
        {note}
        {ready && (analyzer ? 'FAT ' + sample.fat + '% · SNF ' + sample.snf + '%' :
          sample.value + ' ' + (sample.unit === 'L' ? 'L' : sample.unit.toLowerCase()))}
      </div>
      {weightOnly && <small>Weight only. Enter verified litres separately.</small>}
      {ready && !weightOnly && <button type="button" onClick={() => {
        apply(analyzer ? {fat:sample.fat, snf:sample.snf} : {quantity:sample.value});
        clearReading();
        setNote('Applied. Check the form before saving.');
      }}>Use reading</button>}
    </div>
  );
}

export default function DeviceInputs({ scope, apply }) {
  return (
    <details className="machine-panel">
      <summary><Cable size={17}/>Connect devices</summary>
      {navigator.serial ? <>
        <p>Select a separate COM port for each device using its baud rate (8N1).
          Select the vendor, tare the container and press Read before measuring.</p>
        <div className="machine-grid">
          <Device kind="analyzer" scope={scope} apply={apply}/>
          <Device kind="scale" scope={scope} apply={apply}/>
        </div>
      </> : <p>Use desktop Chrome on HTTPS or localhost for serial devices. You can still enter readings manually.</p>}
    </details>
  );
}
