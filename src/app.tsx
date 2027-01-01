export const App = () => {
  const { electron, chrome, node } = window.api.versions

  return (
    <main>
      <h1>Better Calibre</h1>
      <p>
        Electron {electron} · Chrome {chrome} · Node {node}
      </p>
    </main>
  )
}
