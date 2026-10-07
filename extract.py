import pandas as pd
df = pd.read_excel('docs/project-requirements.xlsx', sheet_name='MET and DMET Curriculum')
current_sem = 1
courses = []
for i, row in df.iterrows():
    val = str(row.iloc[0]).strip()
    if val.endswith('Semester'):
        current_sem = int(val[0])
    elif pd.notna(row.iloc[0]) and pd.notna(row.iloc[1]) and val != 'Course Code':
        prefix = val
        num = str(row.iloc[1]).strip()
        if num.endswith('.0'): num = num[:-2]
        title = str(row.iloc[2]).strip()
        lec = row.iloc[3] if pd.notna(row.iloc[3]) else 0
        tut = row.iloc[4] if pd.notna(row.iloc[4]) else 0
        lab = row.iloc[5] if pd.notna(row.iloc[5]) else 0
        
        try:
            lec = int(float(lec))
        except:
            lec = 0
            
        try:
            tut = int(float(tut))
        except:
            tut = 0
            
        try:
            lab = int(float(lab))
        except:
            lab = 0
            
        if not title.lower().startswith('elective'):
            courses.append(f'        ["{prefix}", "{num}", "{title}", {current_sem}, {lec}, {tut}, {lab}],')
            
print('\n'.join(courses))
