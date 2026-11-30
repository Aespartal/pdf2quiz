import { ArrowLeft, LoaderCircle, Smartphone } from 'lucide-react'

type SharedSessionJoinScreenProps = {
  error: string | null
  title?: string
  backLabel?: string
  onRetry: () => void
  onBack: () => void
}

export function SharedSessionJoinScreen({
  error,
  title = 'No se pudo abrir el QR',
  backLabel = 'Volver a importar',
  onRetry,
  onBack,
}: SharedSessionJoinScreenProps) {
  return (
    <main className="app-shell restore-state">
      <div className="progress-icon">
        {error ? <Smartphone size={18} /> : <LoaderCircle className="spin" size={18} />}
      </div>
      <p className="card-kicker">{error ? 'QR DE SESIÓN' : 'TRASPASO LOCAL'}</p>
      <h1>{error ? title : 'Preparando la sesión en este dispositivo…'}</h1>
      {error ? (
        <>
          <p className="muted-copy" role="alert">{error}</p>
          <div className="summary-actions">
            <button className="primary-button" type="button" onClick={onRetry}>Reintentar</button>
            <button className="secondary-button" type="button" onClick={onBack}>
              <ArrowLeft size={15} /> {backLabel}
            </button>
          </div>
        </>
      ) : (
        <p className="muted-copy">
          Comprobando el enlace. El examen se mantiene en este dispositivo.
        </p>
      )}
    </main>
  )
}
