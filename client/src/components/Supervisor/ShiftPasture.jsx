import { Pause, Play } from 'lucide-react';
import { useId, useState } from 'react';
import './pasture.css';

function Cow({ x, y, scale = 1, reverse = false }) {
  return <g transform={`translate(${x} ${y}) scale(${reverse ? -scale : scale} ${scale})`}>
    <ellipse cx="0" cy="0" rx="31" ry="3" fill="#122923" opacity=".2"/>
    <path fill="#433937" d="M-19-20l4 20h4l2-18M9-20l5 20h4l-1-20"/>
    <path fill="#eeaa8e" d="M-20-18q7 13 14 1z"/>
    <path className="cow-tail" d="M-21-29Q-29-26-27-15l-3 6" fill="none" stroke="#352d2a" strokeWidth="2.4" strokeLinecap="round"/>
    <path fill="#fff7df" d="M-23-31Q-21-34-11-32L8-32Q16-36 24-29L21-16L17-14L16-1H11L10-15Q-3-12-16-16L-20-1H-25L-23-17Q-28-24-23-31"/>
    <path fill="#302d2b" d="M-23-31Q-18-34-12-32Q-7-29-13-26T-15-16L-23-17Q-28-24-23-31M-5-32H8Q12-26 6-24Q3-18-5-22Q-8-25-5-32M12-33Q21-36 25-28L21-16L16-14Q9-18 14-24Z"/>
    <path stroke="#332e2a" strokeWidth="3" d="M-25-1h5M11-1h5"/>
    <g className="cow-head">
      <path d="M19-30Q12-31 13-37Q19-37 23-33Q30-36 35-33Q39-38 44-36Q44-30 36-29L35-20Q31-16 25-19Z" fill="#312d2a"/>
      <path d="M25-34Q30-35 32-34L30-25L33-22L27-21L28-26Z" fill="#fff7df"/>
      <ellipse cx="31" cy="-20" rx="6.5" ry="4" fill="#f2ad91"/>
      <path d="M28-20h1M33-20h1M24-29h1M34-29h1" stroke="#58413b" strokeWidth="1.6" strokeLinecap="round"/>
    </g>
  </g>;
}

export default function ShiftPasture({ evening }) {
  const id = useId();
  const [paused, setPaused] = useState(false);
  return <div className={'pasture' + (evening ? ' dusk' : '')} data-paused={paused}>
    <button type="button" className="pasture-toggle" aria-label={paused ? 'Play pasture animation' : 'Pause pasture animation'}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={14}/> : <Pause size={14}/>}
    </button>
    <svg aria-hidden="true" viewBox="0 0 720 120" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--sky)"/><stop offset=".76" stopColor="var(--horizon)"/>
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M0 0H720V120H0Z"/>
      <g className="sunlight" fill="#ffdd70">
        <circle cx="235" cy="37" r="31" opacity=".23"/>
        <circle cx="235" cy="37" r="20" fill="#fff49a"/>
        <g className="sun-rays">{Array.from({length:12},(_,i)=>
          <path key={i} transform={`rotate(${i*30} 235 37)`} stroke="#fff8bd" strokeWidth="2.3" strokeLinecap="round" d="M235 8v5"/>)}</g>
      </g>
      <g className="moonlight" fill="#fff7d9">
        <path d="M241 14A21 21 0 1 0 257 45A20 20 0 0 1 241 14"/>
        {[33,108,171,195,284,336,402,474,540,600,679].map((x,i)=>
          <path key={x} className="star" style={{animationDelay:-i*.65+'s'}} transform={`translate(${x} ${12+(i*23)%35})`} d="M0-4L1-1L4 0L1 1L0 4L-1 1L-4 0L-1-1Z"/>)}
      </g>
      <g className="clouds" fill="#fff">
        {[ [95,30,1],[357,36,.7],[565,21,.9],[670,43,.6] ].map(([x,y,s])=>
          <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M-41 0Q-37-10-23-8Q-11-32 7-13Q25-17 30-5Q40-7 45 0Z"/>)}
      </g>
      <path fill="var(--far)" d="M0 52Q70 21 192 68Q230 76 310 58T485 69Q583 30 720 55V120H0Z"/>
      <path fill="var(--hill)" d="M0 78Q98 45 276 76Q365 101 509 64T720 74V120H0Z"/>
      <g fill="var(--tree)">
        {[19,46,153,170,469,491,617,643,696].map((x,i)=><g key={x} transform={`translate(${x} 79) scale(${.65+i%3*.22})`}>
          <path d="M-2 0L-1-22H1L2 0Z"/><ellipse cy="-27" rx="10" ry="22"/>
        </g>)}
      </g>
      <g transform="translate(110 70)">
        <path fill="#b8583d" d="M-35 0V-24L-19-38H17L34-21V0Z"/>
        <path fill="#813f38" d="M-39-22L-20-40H18L35-22H-3L-19-35L-33-22Z"/>
        <path fill="#fff1d2" d="M-29 0V-18H-10V0H-13V-15H-26V0Z"/>
        <path fill="var(--window)" d="M5-17h7v8H5Zm14 0h7v8h-7z"/>
      </g>
      <path fill="var(--field)" d="M0 66Q157 56 352 82T720 60V120H0Z"/>
      <g stroke="var(--fence)" fill="none">
        <path d="M0 76Q108 64 215 81M0 81Q108 69 215 86M534 79L720 62M534 84L720 67" strokeWidth="1.8"/>
        {Array.from({length:8},(_,i)=><path key={i} d={`M${i*30} ${65+(i-3)**2*.4}v20M${540+i*26} ${73-i*2.4}v18`} strokeWidth="3"/>)}
      </g>
      <path fill="var(--grass)" d="M0 102Q148 76 354 92T720 82V120H0Z"/>
      <g className="herd">
        <Cow x={291} y={99} scale={1.25}/><Cow x={388} y={107} scale={.8} reverse/>
        <Cow x={472} y={95} scale={1.05} reverse/><Cow x={591} y={89} scale={.67}/>
      </g>
      <g fill="#fff2ab" opacity=".78">{Array.from({length:60},(_,i)=>
        <ellipse key={i} cx={i*89%720} cy={98+(i*11)%22+i%5} rx="1.6" ry="1"/>)}</g>
    </svg>
  </div>;
}
