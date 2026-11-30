import { useState } from 'react'
import type { Interaction } from '../domain/question'

type DragDropInteractionProps = {
  interaction: Interaction
  placements: Record<string, string>
  disabled: boolean
  onPlace: (targetId: string, itemId: string | null) => void
}

export function DragDropInteraction({
  interaction,
  placements,
  disabled,
  onPlace,
}: DragDropInteractionProps) {
  const [selectedItem, setSelectedItem] = useState<string | null>(null)
  const itemsById = new Map(interaction.items.map((item) => [item.id, item]))

  const placeItem = (targetId: string, itemId: string) => {
    if (disabled) return
    onPlace(targetId, itemId)
    setSelectedItem(null)
  }

  return (
    <section className="drag-drop-interaction" aria-label="Actividad interactiva">
      <p className="muted-copy">
        Selecciona un elemento y después su destino, o arrástralo. Puedes usar teclado y ratón o toque.
      </p>
      <div className="drag-drop-items" role="group" aria-label="Elementos disponibles">
        {interaction.items.map((item) => {
          const isPlaced = Object.values(placements).includes(item.id)
          return (
            <button
              className={`drag-drop-item${selectedItem === item.id ? ' is-selected' : ''}${isPlaced ? ' is-placed' : ''}`}
              key={item.id}
              type="button"
              draggable={!disabled}
              aria-pressed={selectedItem === item.id}
              disabled={disabled}
              onClick={() => setSelectedItem((current) => current === item.id ? null : item.id)}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', item.id)
                event.dataTransfer.effectAllowed = 'move'
                setSelectedItem(item.id)
              }}
            >
              {item.text}
              {isPlaced && <span className="drag-drop-item-status">Colocado</span>}
            </button>
          )
        })}
      </div>
      <div className="drag-drop-targets" role="group" aria-label="Destinos">
        {interaction.targets.map((target) => {
          const placedItem = itemsById.get(placements[target.id])
          return (
            <button
              className={`drag-drop-target${placedItem ? ' is-filled' : ''}`}
              key={target.id}
              type="button"
              aria-label={`${target.label}: ${placedItem?.text ?? 'sin elemento'}`}
              disabled={disabled}
              onClick={() => {
                if (selectedItem) placeItem(target.id, selectedItem)
                else if (placedItem) onPlace(target.id, null)
              }}
              onDragOver={(event) => {
                if (!disabled) event.preventDefault()
              }}
              onDrop={(event) => {
                event.preventDefault()
                const itemId = event.dataTransfer.getData('text/plain')
                if (interaction.items.some((item) => item.id === itemId)) {
                  placeItem(target.id, itemId)
                }
              }}
            >
              <span className="drag-drop-target-label">{target.label}</span>
              <span>{placedItem?.text ?? 'Selecciona o suelta un elemento aquí'}</span>
            </button>
          )
        })}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {selectedItem
          ? `Elemento seleccionado: ${itemsById.get(selectedItem)?.text ?? selectedItem}. Elige un destino.`
          : `${Object.keys(placements).length} de ${interaction.targets.length} destinos completados.`}
      </p>
    </section>
  )
}
