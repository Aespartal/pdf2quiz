import { useState } from 'react'
import { LockKeyhole, Smartphone, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import type { Exam } from '../domain/exam'
import type { ExamProgress } from '../domain/studyProgress'
import { createSessionHandoffUrl } from '../services/sessionHandoffService'

type ShareSessionDialogProps = {
  exam: Exam
  progress: ExamProgress
  onClose: () => void
  onTransferred: () => void
}

export function ShareSessionDialog({
  exam,
  progress,
  onClose,
  onTransferred,
}: ShareSessionDialogProps) {
  const [url, setUrl] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const createLink = async () => {
    setError(null)
    setIsCreating(true)
    try {
      setUrl(await createSessionHandoffUrl(
        exam,
        progress,
        import.meta.env.BASE_URL,
        window.location.href,
      ))
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'No se pudo preparar la sesión.')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="share-dialog-backdrop">
      <section
        className="share-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        aria-describedby="share-dialog-description"
      >
        <div className="share-dialog-heading">
          <div className="share-dialog-icon"><Smartphone size={19} /></div>
          <button
            className="share-dialog-close"
            type="button"
            aria-label="Cerrar transferencia"
            disabled={isCreating}
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>
        <p className="card-kicker">TRASPASO LOCAL</p>
        <h2 id="share-dialog-title">Abre esta sesión en el móvil</h2>
        <p id="share-dialog-description" className="muted-copy">
          El QR lleva el progreso y la sesión comprimidos en el enlace. El móvil debe tener importado
          el mismo examen; no se suben archivos ni se necesita una cuenta.
        </p>

        <div className="share-consent-note">
          <LockKeyhole size={15} />
          <span>
            El QR puede reutilizarse y no se sincroniza después. Cualquiera que lo escanee podrá abrir
            una copia de esta sesión.
          </span>
        </div>

        {isCreating && (
          <div className="share-waiting" role="status" aria-live="polite">
            Preparando el QR de la sesión…
          </div>
        )}

        {url && (
          <div className="share-qr-panel">
            <QRCodeSVG
              value={url}
              size={420}
              level="L"
              marginSize={4}
              shapeRendering="crispEdges"
              title="Código QR con el progreso local de la sesión"
              bgColor="#ffffff"
              fgColor="#000000"
            />
            <p className="share-scan-label">
              Escanea con la cámara del móvil. Si no lo detecta, sube el brillo y acerca la cámara.
            </p>
            {window.location.hostname === 'localhost' && (
              <p className="share-expiry">
                Esta dirección local no se abrirá desde el móvil. Usa la versión publicada para
                generar un QR accesible.
              </p>
            )}
          </div>
        )}

        {error && <p className="storage-message" role="alert">{error}</p>}

        <div className="share-dialog-actions">
          {!url && !isCreating && (
            <button className="primary-button" type="button" onClick={() => void createLink()}>
              Generar QR local
            </button>
          )}
          {url && (
            <button className="primary-button" type="button" onClick={onTransferred}>
              Ya la abrí: pausar aquí
            </button>
          )}
          <button className="text-button" type="button" disabled={isCreating} onClick={onClose}>
            Volver a la sesión
          </button>
        </div>
      </section>
    </div>
  )
}
