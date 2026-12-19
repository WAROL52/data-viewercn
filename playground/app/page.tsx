export default function Home() {
  return (
    <main>
      <h1>data-viewercn playground</h1>
      <ul>
        <li>
          <a href="/ssr">/ssr</a>: rendered on the server from the URL. Every control is a link or a
          GET form, so it works with JavaScript off.
        </li>
        <li>
          <a href="/csr">/csr</a>: nothing is rendered on the server. The state lives in the URL
          through the History API.
        </li>
        <li>
          <a href="/hybrid">/hybrid</a>: server-rendered first, then the same components take over
          in the browser (inline editing, drag and drop, saved views).
        </li>
      </ul>
    </main>
  )
}
