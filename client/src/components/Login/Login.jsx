import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { login as apiLogin } from '../../services/authService';
import { Milk, Eye, EyeOff, ArrowRight } from 'lucide-react';
import './Login.css';

const Login = () => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiLogin(userId, password);
      const data = res.data;
      const userData = {
        ...data.user,
        requirePasswordChange: Boolean(data.requirePasswordChange),
      };

      login(userData, data.token);
      if (data.user.role === 'ADMIN') navigate('/admin');
      else if (data.user.role === 'SUPERVISOR') navigate('/supervisor');
      else navigate('/vendor');
    } catch (err) {
      if (err.response) {
        setError(err.response.data?.message || 'Login failed. Please check credentials.');
      } else {
        setError('Network connection error. Server is initializing or offline.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="dairy-login">
      <div className="login-wrap">
        <div className="dairy-scene">
          <div className="dairy-wordmark"><Milk size={30}/> Vendor’s Dairy</div>
          <div className="dairy-intro">
            <h1>From the first pour<br/>to the last shift.</h1>
            <p>Milk collections, quality readings and payments for your dairy.</p>
          </div>
          <svg viewBox="0 0 560 282" aria-hidden="true" className="pasture">
            <circle cx="389" cy="107" r="61" fill="#ffdc90"/>
            <path d="M0 122Q81 49 226 115T560 78V282H0" fill="#46957c"/>
            <path d="M0 163Q192 124 321 150T560 121V282H0" fill="#9ace9d"/>
            <g fill="#143f35">
              <path d="M113 157V91L159 61L205 91V157Z" fill="#fff4dc"/>
              <path d="M205 91H287V155H205Z" fill="#e0ae74"/>
              <path d="M102 95L158 53H242L296 95H200L158 65L111 98Z"/>
              <path d="M139 155V113H177V155ZM151 86H165V100H151ZM218 106H232V120H218ZM250 106H264V120H250Z"/>
              <path d="M71 156V65Q87 33 103 65V156Z" fill="#f7d8a8"/>
              <path d="M68 66Q87 32 106 66Z"/>
              <path d="M304 169V125Q282 127 307 61Q332 127 310 125V169ZM328 167V141Q309 142 331 94Q354 143 334 141V167Z"/>
            </g>
            <path d="M0 157Q145 124 360 184T560 199V282H0" fill="#6ab68d"/>
            <path d="M0 236Q83 180 268 172T560 224V282H0" fill="#237960"/>
            <path d="M0 263Q161 183 249 181Q173 209 100 282H0M160 282Q219 214 267 183Q207 270 209 282M282 282L282 184L351 282M391 282L301 184L491 282" fill="#398c6f"/>
            <path d="M560 149Q421 167 288 282H560" fill="#155945"/>
            <path d="M0 185Q130 209 190 282H0" fill="#114e40"/>
          </svg>
        </div>
        <form className="dairy-login-form" onSubmit={handleSubmit}>
          <h2>Welcome back</h2>
          <p>Sign in with your dairy account.</p>
          <label htmlFor="login-code">User ID or login code</label>
          <input id="login-code" autoComplete="username" required placeholder="Enter your ID"
            value={userId} onChange={e => setUserId(e.target.value)}/>
          <label htmlFor="login-pass">Password</label>
          <div className="password-wrap">
            <input id="login-pass" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
              required placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)}/>
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
          </div>
          {error && <div role="alert">{error}</div>}
          <button type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={18}/></button>
        </form>
      </div>
    </main>
  );
};

export default Login;
