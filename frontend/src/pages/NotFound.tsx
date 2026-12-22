import { Link } from 'react-router'
import { Meta } from '../components/Meta'

export default function NotFound() {
  return (
    <div className="container section">
      <Meta title="Page not found | Arihu IT Solutions" description="This page does not exist." />
      <h1>Page not found</h1>
      <p>We could not find that page.</p>
      <Link to="/" className="btn">
        Back to home
      </Link>
    </div>
  )
}
