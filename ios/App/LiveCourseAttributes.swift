import ActivityKit

struct LiveCourseAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var checked: Int
        var total: Int
        var isFinished: Bool
    }

    var familyName: String
    var listTitle: String
}
