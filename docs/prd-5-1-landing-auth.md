# PRD 5.1 landing and sign-in

The live application routes `/` and `/login` opt into Design System v2 through `EditorialFrame`. Candidate B uses locally hosted Newsreader, Manrope and IBM Plex Mono. Candidate A remains available in the PRD 5.0 fixture. The production wordmark is retained. The paper grid, layered algebra exercise and pen annotation are original CSS and text; they need no designer source assets.

The booking and sign-in links lead to the existing `/login` entry. Native labelled selectors use the launch area, grade and subject configuration and the existing booking objective keys. Their selections are optional and ephemeral. Debate & Communication Skills is marked coming soon because the booking flow does the same. The receipt and hero display ₹199 for eligible first classes and ₹499 regularly for 50 minutes, as specified in the checkout migration. Checkout continues to own the actual quote and offer eligibility.

The mobile masthead uses a native disclosure with keyboard dismissal and focus return. Native FAQ disclosures support browser keyboard and touch behavior. Control hover and active feedback use V2 timing with reduced-motion support. The source has no existing public policy links to retain; published phone, WhatsApp and email remain available where relevant.

The reference informed the editorial heading hierarchy, inline worksheet blanks, graph-paper backdrop, illustration, ruled rows and receipt. The landing page uses the reference’s composition with a worked Class 8 example and concise copy about the supported HSR service. The sign-in sheet presents the existing Google action, account privacy copy and support. Its provider and session handling are unchanged. The design excludes the sample OTP and role chooser and uses only current service claims.

## Analytics contracts

| Event | Previous surface | PRD 5.1 surface and preserved properties |
| --- | --- | --- |
| `landing_page_viewed` | Landing route | Same route and server call |
| `landing_primary_cta_clicked` | Hero and navbar booking links | Same placements and legacy `cta_text: Sign Up & Book Tuitions` |
| `landing_login_clicked` | Hero and navbar login links | Same placements and `cta_text: Log In` |
| `landing_section_cta_clicked` | Pricing and parent expectations | Receipt and closing call to action retain `pricing` and `parent_expectations` for both `section_name` and `cta_location`, with the original booking CTA text |
| `landing_pricing_viewed` | Price section | Receipt with `section_name: pricing` |
| `landing_learning_artifacts_viewed` | Learning artifacts section | Worked example with `section_name: learning_artifacts` |
| `landing_faq_opened` | Ruled accordion predecessor | Native disclosures keep the same `faq_question` strings and log on open |
| `landing_footer_cta_clicked` | Footer login | Same placement and login CTA text |
| `login_page_viewed`, `google_login_clicked`, `auth_error_shown`, `google_login_completed`, `post_login_routed` | Auth entry, Google button and callback | Same locations, event names and properties |

The hero fields do not send analytics. Public events still use the existing local tracking wrapper. Auth callback, protected routes and auth outcome tracking are unchanged. The project’s Preview deployment should be confirmed against an isolated backend before connected Google testing.
