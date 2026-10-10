import openpyxl

wb = openpyxl.load_workbook(r'c:\Users\Zeyad Elsawi\Desktop\mark-mowahed-el-katren\docs\project-requirements.xlsx')
sheet = wb['MET and DMET Curriculum']
for row in sheet.iter_rows(min_row=3, max_col=7):
    vals = [cell.value for cell in row]
    if vals[0] and isinstance(vals[1], float):
        print(f'{vals[0]} {int(vals[1])}: {vals[2]} (L:{vals[3]} T:{vals[4]} Lab:{vals[5]})')
