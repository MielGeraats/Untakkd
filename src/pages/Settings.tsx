import { canSeeWrapped } from '../lib/wrapped'
import { useMe } from '../lib/auth'
import { Link } from 'react-router-dom'
import { ProfileForm } from '../components/ProfileForm'
import { supabase } from '../lib/supabase'

export function Settings() {
  const me = useMe()
  return (
    <div>
      <h1 className="page-title">Instellingen</h1>
      <div className="card p-5"><ProfileForm submitLabel="Opslaan" /></div>
      {canSeeWrapped(me) && <Link to="/wrapped" className="card mt-4 flex items-center justify-between p-5 font-black hover:bg-white">🎁 Mijn Untakkd Wrapped <span className="text-leaf-600">→</span></Link>}
      <Link to="/nieuw" className="card mt-4 flex items-center justify-between p-5 font-black hover:bg-white">✨ Wat is er nieuw? <span className="text-leaf-600">→</span></Link>
      <div className="card mt-4 space-y-3 p-5 text-sm text-leaf-800/70">
        <p className="font-bold text-leaf-900">Zet de app op je telefoon</p>
        <p><b>iPhone:</b> open deze site in Safari → Deel → <i>Zet op beginscherm</i>.</p>
        <p><b>Android:</b> Chrome-menu ⋮ → <i>App installeren</i> / <i>Toevoegen aan startscherm</i>.</p>
      </div>
      <button className="btn btn-danger mt-4 w-full" onClick={() => supabase.auth.signOut()}>Uitloggen (doei 👋)</button>
    </div>
  )
}
