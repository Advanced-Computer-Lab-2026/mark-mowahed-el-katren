import mongoose from "mongoose";

async function createSwapGroup() {
    await mongoose.connect('mongodb://localhost:27017/university_scheduling');
    
    // Grab the existing models
    const ScheduleGroup = mongoose.model('ScheduleGroup', new mongoose.Schema({}, { strict: false, collection: 'schedulegroups' }));
    
    // Find Group 1 to duplicate its structure (could be string or int depending on how it was seeded)
    const group1 = await ScheduleGroup.findOne({ groupNumber: { $in: [1, "1"] } });
    if (!group1) {
        console.log("Group 1 not found");
        process.exit(1);
    }
    
    // Create Group 3 with the exact same courses, so it passes the 'sameCourseSet' check
    const group3 = await ScheduleGroup.create({
        academicTerm: group1.academicTerm,
        groupNumber: 3,
        major: group1.major,
        semester: group1.semester,
        status: "published",
        entries: group1.entries // Exact same courses
    });
    
    console.log("Successfully created Group 3 for swap testing:", group3._id.toString());
    
    await mongoose.disconnect();
    process.exit(0);
}
createSwapGroup();
