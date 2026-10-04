import mongoose from "mongoose";

async function fix() {
    await mongoose.connect('mongodb://localhost:27017/university_scheduling');
    const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false, collection: 'users' }));
    const Advisor = mongoose.model('Advisor', new mongoose.Schema({}, { strict: false, collection: 'users' }));
    const adv = await Advisor.findOne({ email: 'ahmed.advisor@guc.edu.eg' });
    await Student.updateOne(
        { email: 'hassan.normal@student.guc.edu.eg' }, 
        { $set: { advisor: adv._id } }
    );
    console.log('Hassan now has advisor:', adv.email);
    await mongoose.disconnect();
}
fix();
