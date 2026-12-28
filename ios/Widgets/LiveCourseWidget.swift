import WidgetKit
import SwiftUI
import ActivityKit

struct LiveCourseActivityView: View {
    let state: LiveCourseAttributes.ContentState
    let title: String

    private var progress: Double {
        state.total == 0 ? 0 : Double(state.checked) / Double(state.total)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.headline)
                .lineLimit(1)
            Text("\(state.checked)/\(state.total) produits")
                .font(.subheadline)
            ProgressView(value: progress)
            Text(state.isFinished ? "Courses terminées" : "Course en cours")
                .font(.caption)
                .foregroundStyle(state.isFinished ? .green : .secondary)
        }
        .padding()
    }
}

@main
struct LiveCourseWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LiveCourseAttributes.self) { context in
            LiveCourseActivityView(
                state: context.state,
                title: context.attributes.listTitle
            )
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.attributes.listTitle)
                            .font(.headline)
                            .lineLimit(1)
                        Text("\(context.state.checked)/\(context.state.total) produits")
                            .font(.caption)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Image(systemName: context.state.isFinished ? "checkmark.circle.fill" : "cart.fill")
                        .font(.title2)
                        .foregroundStyle(context.state.isFinished ? .green : .blue)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ProgressView(
                        value: context.state.total == 0 ? 0 : Double(context.state.checked) / Double(context.state.total)
                    )
                    .tint(.green)
                }
            } compactLeading: {
                Image(systemName: "cart.fill")
            } compactTrailing: {
                Text("\(context.state.checked)/\(context.state.total)")
            } minimal: {
                Image(systemName: "cart.fill")
            }
        }
        .configurationDisplayName("Suivi des courses")
        .description("Affiche l’avancement de ta liste de courses.")
    }
}
