import { Link } from 'react-router'
import { Meta } from '../components/Meta'

export default function NotFound() {
  return (
    <div className="chapter split on-offwhite">
      <Meta title="Page not found | Arihu IT Solutions" description="This page does not exist." />
      <h1>Page not found</h1>
      <div>
        <p>We could not find that page.</p>
        <p className="actions">
          <Link to="/" className="btn">
            Back to home
          </Link>
        </p>
      </div>
    </div>
  )
}
